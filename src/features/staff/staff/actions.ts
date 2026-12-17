"use server";

// A-48 Create / Edit Staff and A-47's delete: admin only (PRD §2.2). Each
// action checks the role first, validates with the form's schema, then
// applies the rules the schema can't: the chosen designation and department
// must still be offered (BR-G2), and the Staff Id, the email (among every
// user) and the phone (among staff, by its digits) must be free (BR-P4,
// BR-P7). The checks say so first; the unique indexes (P2002) have the last
// word, and the checks then name the field.
//
// BR-P5: the teacher's login (a Better Auth user with a credential account,
// lib/accounts.ts) is created in the same transaction as the staff row, the
// documents and the file rows. BR-P7 (OQ-23): every staff member is a
// teacher; the role is never read from the request.
//
// Files (BR-G5) follow lib/uploads.ts, as the student actions do: the new
// files are checked and written first; one transaction creates their rows,
// links them and deletes the replaced rows; only after the commit are the
// replaced files deleted from disk. If the transaction fails, the new files
// are deleted.
import { revalidatePath } from "next/cache";
import { ACADEMIC_PATH } from "@/features/academic/entities";
import { DEFAULT_PASSWORD } from "@/features/auth/schemas";
import { phoneDigits } from "@/features/students/guardians/rules";
import type { Prisma } from "@/generated/prisma/client";
import { createLoginUser, prepareLogin } from "@/lib/accounts";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { gone, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordMessages } from "@/lib/record";
import {
  checkDocument,
  checkImage,
  createFileRow,
  removeStoredFiles,
  storeFiles,
  type CheckedFile,
  type StoredFile,
} from "@/lib/uploads";
import { STAFF_NOUNS, STAFF_PATH } from "../entities";
import { staffFormOptions, type KeptChoices } from "./queries";
import {
  cantDelete,
  choiceProblems,
  documentField,
  fullName,
  parseUserId,
  STAFF_MESSAGES,
  STAFF_ROLE,
  type DeleteBlocker,
} from "./rules";
import {
  staffFieldErrors,
  staffInputFrom,
  staffSchema,
  type StaffFormMode,
  type StaffValues,
} from "./schemas";

const M = STAFF_MESSAGES;
// "Staff created successfully"; the rest name a staff member.
const m = {
  ...recordMessages(STAFF_NOUNS),
  notFound: M.notFound,
  saveFailed: M.saveFailed,
  deleteFailed: M.deleteFailed,
};
const PATH = STAFF_PATH.staff;

type Saved = ActionResult<{ userId: string }>;
type StoredFileRef = { id: number; storageKey: string };

/** Where a new file goes: the photo or a document row. */
type FileSlot = { kind: "image" } | { kind: "document"; name: string };
type NewFile = { slot: FileSlot; file: CheckedFile };
type WrittenFile = { slot: FileSlot; stored: StoredFile };

export async function createStaff(formData: unknown): Promise<Saved> {
  const current = await requireRole("admin");
  const form = await readForm(formData, "create");
  if (!form.ok) return form.result;
  const { values, files } = form;

  let written: WrittenFile[] = [];
  try {
    const refused = await refusedChoices(values);
    if (refused) return checkFields(refused);
    const taken = await conflicts(values, null);
    if (taken) return checkFields(taken);

    const login = await prepareLogin(
      values.passwordMode === "CUSTOM"
        ? (values.password ?? "")
        : DEFAULT_PASSWORD,
    );
    written = await writeFiles(files);
    await prisma.$transaction(async (tx) => {
      const ids = await createFileRows(tx, written, current.user.id);
      await createLoginUser(tx, login, {
        ...userColumns(values),
        role: STAFF_ROLE,
      });
      const staff = await tx.staff.create({
        data: {
          ...staffColumns(values),
          userId: login.userId,
          imageFileId: ids.image ?? null,
          // The default password must be changed at the first sign-in.
          mustChangePassword: values.passwordMode === "DEFAULT",
        },
        select: { id: true },
      });
      await createDocuments(tx, staff.id, ids.documents);
    });
    revalidateLists();
    return { ok: true, data: { userId: login.userId } };
  } catch (error) {
    await removeStoredFiles(written.map((file) => file.stored));
    if (prismaCode(error) === "P2002") {
      const taken = await conflicts(values, null);
      if (taken) return checkFields(taken);
    }
    logActionError("create staff", error);
    return { ok: false, error: m.saveFailed };
  }
}

// Keyed by the teacher's user id: a teacher made by the seed has no staff
// row, and their first save creates it. The password is not part of an
// edit. A file is replaced only when a new one is chosen, and deleted only
// when asked to.
export async function updateStaff(
  userId: unknown,
  formData: unknown,
): Promise<Saved> {
  const current = await requireRole("admin");
  const id = parseUserId(userId);
  if (id === null) return { ok: false, error: m.saveFailed };
  const form = await readForm(formData, "edit");
  if (!form.ok) return form.result;
  const { values, files } = form;

  let written: WrittenFile[] = [];
  let replaced: StoredFileRef[] | null;
  try {
    const existing = await prisma.user.findFirst({
      where: { id, role: STAFF_ROLE },
      select: {
        staff: { select: { designationId: true, departmentId: true } },
      },
    });
    if (!existing) return gone(m, PATH);
    const refused = await refusedChoices(values, {
      designationId: existing.staff?.designationId,
      departmentId: existing.staff?.departmentId,
    });
    if (refused) return checkFields(refused);
    const taken = await conflicts(values, id);
    if (taken) return checkFields(taken);

    written = await writeFiles(files);
    replaced = await prisma.$transaction(async (tx) => {
      // Read inside the transaction, so the rows deleted are the ones the
      // new files replace.
      const user = await tx.user.findFirst({
        where: { id, role: STAFF_ROLE },
        select: {
          staff: {
            select: {
              id: true,
              imageFile: STORED,
              documents: {
                where: { id: { in: values.removeDocumentIds } },
                select: { id: true, file: STORED },
              },
            },
          },
        },
      });
      if (!user) return null;
      const ids = await createFileRows(tx, written, current.user.id);
      const old = user.staff;
      const oldFiles: StoredFileRef[] = [];
      const dropImage = ids.image !== undefined || values.removeImage;
      if (dropImage && old?.imageFile) oldFiles.push(old.imageFile);

      let staffId: number;
      if (old) {
        await tx.staff.update({
          where: { id: old.id },
          data: {
            ...staffColumns(values),
            ...(dropImage ? { imageFileId: ids.image ?? null } : {}),
          },
        });
        staffId = old.id;
        if (old.documents.length > 0) {
          await tx.staffDocument.deleteMany({
            where: {
              id: { in: old.documents.map((document) => document.id) },
              staffId,
            },
          });
          oldFiles.push(...old.documents.map((document) => document.file));
        }
      } else {
        const created = await tx.staff.create({
          data: {
            ...staffColumns(values),
            userId: id,
            imageFileId: ids.image ?? null,
          },
          select: { id: true },
        });
        staffId = created.id;
      }
      await createDocuments(tx, staffId, ids.documents);
      // The login follows the staff record: its name, email (the login
      // email), phone and date of birth.
      await tx.user.update({ where: { id }, data: userColumns(values) });
      // BR-P6: an inactive staff member is signed out everywhere now; the
      // session hook refuses new sign-ins until they are active again.
      if (values.status === "INACTIVE") {
        await tx.session.deleteMany({ where: { userId: id } });
      }
      await deleteFileRows(tx, oldFiles);
      return oldFiles;
    });
  } catch (error) {
    await removeStoredFiles(written.map((file) => file.stored));
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") {
      const taken = await conflicts(values, id);
      if (taken) return checkFields(taken);
    }
    logActionError("update staff", error);
    return { ok: false, error: m.saveFailed };
  }

  if (replaced === null) {
    await removeStoredFiles(written.map((file) => file.stored));
    return gone(m, PATH);
  }
  // Committed: the replaced files are no longer used.
  await removeStoredFiles(replaced);
  revalidateLists();
  return { ok: true, data: { userId: id } };
}

// A real delete, of the staff member and their login, keyed by the user id
// (a teacher without a staff row too). First the checks that say why it
// can't go (BR-G3); then in one transaction the documents, the staff row,
// the file rows and the user (its sessions and accounts go with it,
// onDelete: Cascade); the files leave the disk after the commit.
export async function deleteStaff(userId: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const id = parseUserId(userId);
  if (id === null) return { ok: false, error: m.deleteFailed };

  let removed: StoredFileRef[] | null;
  try {
    const user = await prisma.user.findFirst({
      where: { id, role: STAFF_ROLE },
      select: {
        name: true,
        staff: { select: { firstName: true, lastName: true } },
      },
    });
    if (!user) return gone(m, PATH);
    const blocker = await deleteBlocker(id);
    if (blocker) {
      const name = user.staff ? fullName(user.staff) : user.name;
      return { ok: false, error: cantDelete(name, blocker), code: "IN_USE" };
    }
    removed = await prisma.$transaction(async (tx) => {
      const found = await tx.user.findFirst({
        where: { id, role: STAFF_ROLE },
        select: {
          staff: {
            select: {
              id: true,
              imageFile: STORED,
              documents: { select: { file: STORED } },
            },
          },
        },
      });
      if (!found) return null;
      const files: StoredFileRef[] = [];
      const { staff } = found;
      if (staff) {
        await tx.staffDocument.deleteMany({ where: { staffId: staff.id } });
        await tx.staff.delete({ where: { id: staff.id } });
        if (staff.imageFile) files.push(staff.imageFile);
        files.push(...staff.documents.map((document) => document.file));
        await deleteFileRows(tx, files);
      }
      await tx.user.delete({ where: { id } });
      return files;
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    // Something started pointing at the user after the checks ran.
    if (code === "P2003") {
      return { ok: false, error: M.linkedRecords, code: "IN_USE" };
    }
    logActionError("delete staff", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === null) return gone(m, PATH);
  await removeStoredFiles(removed);
  revalidateLists();
  return { ok: true };
}

/**
 * Why the teacher can't be deleted, in the order the messages are given:
 * they teach in Subject Assign, are in the class routine, manage a
 * department, or uploaded files.
 * null when nothing points at them.
 */
async function deleteBlocker(userId: string): Promise<DeleteBlocker | null> {
  const [assigned, scheduled, managed, uploaded] = await Promise.all([
    prisma.subjectAssignItem.count({ where: { teacherId: userId } }),
    prisma.classRoutine.count({ where: { teacherId: userId } }),
    prisma.department.count({ where: { managerUserId: userId } }),
    prisma.uploadedFile.count({ where: { uploadedById: userId } }),
  ]);
  if (assigned > 0) return "subjectAssign";
  if (scheduled > 0) return "classRoutine";
  if (managed > 0) return "manager";
  if (uploaded > 0) return "files";
  return null;
}

const STORED = { select: { id: true, storageKey: true } } as const;

type ReadForm =
  | { ok: true; values: StaffValues; files: NewFile[] }
  | { ok: false; result: ActionResult<never> };

/**
 * The form's values, checked by the schema, and its chosen files, each read
 * and checked again by its whole content (BR-G5).
 */
async function readForm(
  formData: unknown,
  mode: StaffFormMode,
): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await staffSchema(mode).safeParseAsync(
    staffInputFrom(formData),
  );
  if (!parsed.success) {
    return { ok: false, result: checkFields(staffFieldErrors(parsed.error)) };
  }
  const values = parsed.data;
  const files: NewFile[] = [];
  const refuse = (field: string, error: string): ReadForm => ({
    ok: false,
    result: checkFields({ [field]: error }),
  });

  if (values.image) {
    const checked = await checkImage(values.image);
    if (!checked.ok) return refuse("image", checked.error);
    files.push({ slot: { kind: "image" }, file: checked.file });
  }
  for (const [index, row] of values.documents.entries()) {
    // The schema already refused a row with a name but no file.
    if (!row.file) continue;
    const checked = await checkDocument(row.file);
    if (!checked.ok) return refuse(documentField(index, "file"), checked.error);
    files.push({
      slot: { kind: "document", name: row.name },
      file: checked.file,
    });
  }
  return { ok: true, values, files };
}

function checkFields(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/** The staff row's own columns, as the form gives them. */
function staffColumns(values: StaffValues) {
  return {
    staffCode: values.staffCode,
    designationId: values.designationId,
    departmentId: values.departmentId,
    firstName: values.firstName,
    lastName: values.lastName,
    fatherName: values.fatherName,
    motherName: values.motherName,
    gender: values.gender,
    dateOfBirth: fromIsoDate(values.dateOfBirth),
    joiningDate: values.joiningDate ? fromIsoDate(values.joiningDate) : null,
    maritalStatus: values.maritalStatus,
    phone: values.phone,
    phoneDigits: phoneDigits(values.phone),
    emergencyContact: values.emergencyContact,
    // Text to Decimal: no float in between.
    basicSalary: values.basicSalary,
    currentAddress: values.currentAddress,
    permanentAddress: values.permanentAddress,
    status: values.status,
  };
}

/** What the login user shows: the top bar and My Profile read these. */
function userColumns(values: StaffValues) {
  return {
    name: fullName(values),
    email: values.email,
    phone: values.phone,
    dateOfBirth: fromIsoDate(values.dateOfBirth),
  };
}

/**
 * Which chosen designation or department is no longer offered; null when
 * both are. `keep` holds the staff member's own on edit.
 */
async function refusedChoices(
  values: StaffValues,
  keep?: Partial<KeptChoices>,
): Promise<FieldErrors | null> {
  const options = await staffFormOptions(keep);
  const errors = choiceProblems(values, {
    designationIds: new Set(options.designations.map((choice) => choice.id)),
    departmentIds: new Set(options.departments.map((choice) => choice.id)),
  });
  return Object.keys(errors).length > 0 ? errors : null;
}

/**
 * Which unique value someone else already has: the Staff Id (BR-P7; the
 * collation ignores case), the email (BR-P4: among all users) and the
 * phone (BR-P4: among staff, by its digits). `self` is the edited
 * teacher's user id. null when none is taken.
 */
async function conflicts(
  values: StaffValues,
  self: string | null,
): Promise<FieldErrors | null> {
  const notSelfStaff = self === null ? {} : { userId: { not: self } };
  const notSelfUser = self === null ? {} : { id: { not: self } };
  const [code, email, phone] = await Promise.all([
    prisma.staff.findFirst({
      where: { staffCode: values.staffCode, ...notSelfStaff },
      select: { id: true },
    }),
    prisma.user.findFirst({
      where: { email: values.email, ...notSelfUser },
      select: { id: true },
    }),
    prisma.staff.findFirst({
      where: { phoneDigits: phoneDigits(values.phone), ...notSelfStaff },
      select: { id: true },
    }),
  ]);
  const errors: FieldErrors = {};
  if (code) errors.staffCode = M.staffCodeTaken;
  if (email) errors.email = M.emailTaken;
  if (phone) errors.phone = M.phoneTaken;
  return Object.keys(errors).length > 0 ? errors : null;
}

/** Writes the new files to disk; each keeps the slot it was chosen for. */
async function writeFiles(files: readonly NewFile[]): Promise<WrittenFile[]> {
  const stored = await storeFiles(files.map((item) => item.file));
  return stored.flatMap((file, index) => {
    const item = files[index];
    return item ? [{ slot: item.slot, stored: file }] : [];
  });
}

type FileIds = {
  image?: number;
  documents: { name: string; fileId: number }[];
};

/** Creates the new files' rows: the staff member's links to them. */
async function createFileRows(
  tx: Prisma.TransactionClient,
  written: readonly WrittenFile[],
  uploadedById: string,
): Promise<FileIds> {
  const ids: FileIds = { documents: [] };
  for (const { slot, stored } of written) {
    const fileId = await createFileRow(tx, stored, uploadedById);
    if (slot.kind === "document") {
      ids.documents.push({ name: slot.name, fileId });
    } else {
      ids.image = fileId;
    }
  }
  return ids;
}

async function createDocuments(
  tx: Prisma.TransactionClient,
  staffId: number,
  documents: FileIds["documents"],
): Promise<void> {
  if (documents.length === 0) return;
  await tx.staffDocument.createMany({
    data: documents.map((document) => ({ staffId, ...document })),
  });
}

async function deleteFileRows(
  tx: Prisma.TransactionClient,
  files: readonly StoredFileRef[],
): Promise<void> {
  if (files.length === 0) return;
  await tx.uploadedFile.deleteMany({
    where: { id: { in: files.map((file) => file.id) } },
  });
}

/**
 * Every page that shows staff: the list and its forms, the Department and
 * Designation pages (managers, in-use checks) and Subject Assign (teacher
 * names).
 */
function revalidateLists(): void {
  revalidatePath(PATH, "layout");
  revalidatePath(ACADEMIC_PATH.subjectAssign, "layout");
}
