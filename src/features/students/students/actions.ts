"use server";

// A-32 Student Create / Edit: admin only (PRD §2.2); teachers only read.
// Each action checks the role first, validates with the form's schema, then
// applies the rules the schema can't: the chosen department, class-section,
// shift, category and guardian must still be offered (BR-A1, BR-G2), and
// Admission No, Roll No (per class-section in the working session), email
// and username must be free. The checks say so first; the unique indexes (P2002) have the
// last word, and the checks then name the field.
//
// BR-P5: the student's login (a Better Auth user with a credential account)
// is created in the same transaction as the student, the enrollment, the
// documents and the file rows, with Better Auth's own hasher and ids, as
// prisma/seed.ts does: all of them are saved, or none.
//
// Files (BR-G5) follow lib/uploads.ts: the new files are checked by content
// and written first; then one transaction creates their rows, links them and
// deletes the replaced rows; only after the commit are the replaced files
// deleted from disk. If the transaction fails, the new files are deleted.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { auth } from "@/lib/auth";
import { gone, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  checkDocument,
  checkImage,
  createFileRow,
  removeStoredFiles,
  storeFiles,
  type CheckedFile,
  type StoredFile,
} from "@/lib/uploads";
import {
  STUDENT_NOUNS,
  STUDENTS_PATH,
  TEACHER_STUDENTS_PATH,
} from "../entities";
import { listSiblings, studentFormOptions, type KeptChoices } from "./queries";
import {
  choiceProblems,
  DEFAULT_PASSWORD,
  documentField,
  fullName,
  loginEmailOf,
  placeholderEmail,
  rollNoTaken,
  STUDENT_MESSAGES,
  usernameFor,
  type StudentChoices,
} from "./rules";
import {
  studentFieldErrors,
  studentInputFrom,
  studentSchema,
  type Sibling,
  type StudentFormMode,
  type StudentValues,
} from "./schemas";

const m = recordMessages(STUDENT_NOUNS);
const M = STUDENT_MESSAGES;
const PATH = STUDENTS_PATH.students;

type Saved = ActionResult<{ id: number }>;
type StoredFileRef = { id: number; storageKey: string };

/** Where a new file goes: the photo, the previous-school file or a row. */
type FileSlot =
  | { kind: "image" }
  | { kind: "previousSchoolFile" }
  | { kind: "document"; name: string };
type NewFile = { slot: FileSlot; file: CheckedFile };
type WrittenFile = { slot: FileSlot; stored: StoredFile };

export async function createStudent(formData: unknown): Promise<Saved> {
  const current = await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: M.noSession };
  const form = await readForm(formData, "create");
  if (!form.ok) return form.result;
  const { values, files } = form;
  const account = usernameFor(values.username, values.admissionNo);
  const loginEmail = loginEmailOf(values.email, account.username);

  let written: WrittenFile[] = [];
  try {
    const refused = await refusedChoices(values);
    if (refused) return checkFields(refused);
    const taken = await conflicts(values, session.id, null, account.username);
    if (taken) return checkFields(taken);

    // Better Auth's own context: the same hasher and id format sign-up uses.
    const ctx = await auth.$context;
    const userId = ctx.generateId({ model: "user" });
    const accountId = ctx.generateId({ model: "account" });
    if (!userId || !accountId) {
      throw new Error("Better Auth must generate ids in the app");
    }
    const password =
      values.passwordMode === "CUSTOM"
        ? (values.password ?? "")
        : DEFAULT_PASSWORD;
    const hash = await ctx.password.hash(password);

    written = await writeFiles(files);
    const student = await prisma.$transaction(async (tx) => {
      const ids = await createFileRows(tx, written, current.user.id);
      await tx.user.create({
        data: {
          id: userId,
          name: fullName(values),
          email: loginEmail,
          emailVerified: false,
          role: "student",
          ...account,
          accounts: {
            create: {
              id: accountId,
              providerId: "credential",
              // Better Auth uses the user id as the credential account id.
              accountId: userId,
              password: hash,
            },
          },
        },
        select: { id: true },
      });
      const created = await tx.student.create({
        data: {
          ...studentColumns(values),
          userId,
          imageFileId: ids.image ?? null,
          previousSchoolFileId: ids.previousSchoolFile ?? null,
          // The default password must be changed at the first sign-in.
          mustChangePassword: values.passwordMode === "DEFAULT",
        },
        select: { id: true },
      });
      await tx.studentEnrollment.create({
        data: {
          studentId: created.id,
          sessionId: session.id,
          ...placement(values),
        },
      });
      await createDocuments(tx, created.id, ids.documents);
      return created;
    });
    revalidateLists();
    return { ok: true, data: { id: student.id } };
  } catch (error) {
    await removeStoredFiles(written.map((file) => file.stored));
    if (prismaCode(error) === "P2002") {
      const taken = await conflicts(values, session.id, null, account.username);
      if (taken) return checkFields(taken);
    }
    logActionError("create student", error);
    return { ok: false, error: m.saveFailed };
  }
}

// The username and password are not part of an edit. A file is replaced
// only when a new one is chosen, and deleted only when asked to (or, for the
// previous-school document, when Attend School Previously is unticked).
export async function updateStudent(
  id: unknown,
  formData: unknown,
): Promise<Saved> {
  const current = await requireRole("admin");
  const studentId = recordIdSchema.safeParse(id);
  if (!studentId.success) return { ok: false, error: m.saveFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: M.noSession };
  const form = await readForm(formData, "edit");
  if (!form.ok) return form.result;
  const { values, files } = form;

  let written: WrittenFile[] = [];
  let replaced: StoredFileRef[] | null;
  try {
    const existing = await prisma.student.findUnique({
      where: { id: studentId.data },
      select: {
        userId: true,
        departmentId: true,
        studentCategoryId: true,
        guardianId: true,
        user: { select: { username: true, email: true } },
        enrollments: {
          where: { sessionId: session.id },
          select: { classId: true, sectionId: true, shiftId: true },
        },
      },
    });
    if (!existing) return gone(m, PATH);
    const enrolled = existing.enrollments[0];
    const refused = await refusedChoices(values, {
      departmentId: existing.departmentId,
      classId: enrolled?.classId,
      sectionId: enrolled?.sectionId,
      shiftId: enrolled?.shiftId,
      studentCategoryId: existing.studentCategoryId,
      guardianId: existing.guardianId,
    });
    if (refused) return checkFields(refused);
    const self = { studentId: studentId.data, userId: existing.userId };
    const taken = await conflicts(values, session.id, self, null);
    if (taken) return checkFields(taken);
    // A student without an email of their own signs in with the placeholder.
    const { username } = existing.user;
    const loginEmail =
      values.email ??
      (username === null ? existing.user.email : placeholderEmail(username));

    written = await writeFiles(files);
    replaced = await prisma.$transaction(async (tx) => {
      // Read inside the transaction, so the rows deleted are the ones the
      // new files replace.
      const old = await tx.student.findUnique({
        where: { id: studentId.data },
        select: {
          imageFile: STORED,
          previousSchoolFile: STORED,
          documents: {
            where: { id: { in: values.removeDocumentIds } },
            select: { id: true, file: STORED },
          },
        },
      });
      if (!old) return null;
      const ids = await createFileRows(tx, written, current.user.id);
      const oldFiles: StoredFileRef[] = [];

      const dropImage = ids.image !== undefined || values.removeImage;
      if (dropImage && old.imageFile) oldFiles.push(old.imageFile);
      const dropPrevious =
        ids.previousSchoolFile !== undefined ||
        values.removePreviousSchoolFile ||
        !values.attendedPreviously;
      if (dropPrevious && old.previousSchoolFile) {
        oldFiles.push(old.previousSchoolFile);
      }

      await tx.student.update({
        where: { id: studentId.data },
        data: {
          ...studentColumns(values),
          ...(dropImage ? { imageFileId: ids.image ?? null } : {}),
          ...(dropPrevious
            ? { previousSchoolFileId: ids.previousSchoolFile ?? null }
            : {}),
        },
      });
      if (old.documents.length > 0) {
        await tx.studentDocument.deleteMany({
          where: {
            id: { in: old.documents.map((document) => document.id) },
            studentId: studentId.data,
          },
        });
        oldFiles.push(...old.documents.map((document) => document.file));
      }
      await createDocuments(tx, studentId.data, ids.documents);
      await tx.studentEnrollment.upsert({
        where: {
          studentId_sessionId: {
            studentId: studentId.data,
            sessionId: session.id,
          },
        },
        update: placement(values),
        create: {
          studentId: studentId.data,
          sessionId: session.id,
          ...placement(values),
        },
      });
      // The login follows the student: its name, and its email (BR-P5).
      await tx.user.update({
        where: { id: existing.userId },
        data: { name: fullName(values), email: loginEmail },
      });
      // BR-P6: an inactive student is signed out everywhere now; the
      // session hook refuses new sign-ins until they are active again.
      if (values.status === "INACTIVE") {
        await tx.session.deleteMany({ where: { userId: existing.userId } });
      }
      await deleteFileRows(tx, oldFiles);
      return oldFiles;
    });
  } catch (error) {
    await removeStoredFiles(written.map((file) => file.stored));
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") {
      const existing = await prisma.student.findUnique({
        where: { id: studentId.data },
        select: { userId: true },
      });
      const self = existing
        ? { studentId: studentId.data, userId: existing.userId }
        : null;
      const taken = await conflicts(values, session.id, self, null);
      if (taken) return checkFields(taken);
    }
    logActionError("update student", error);
    return { ok: false, error: m.saveFailed };
  }

  if (replaced === null) {
    await removeStoredFiles(written.map((file) => file.stored));
    return gone(m, PATH);
  }
  // Committed: the replaced files are no longer used.
  await removeStoredFiles(replaced);
  revalidateLists();
  return { ok: true, data: { id: studentId.data } };
}

// A real delete, of the student and their login: in one transaction the
// documents, the enrollments, the student, the file rows and the user (its
// sessions and accounts go with it, onDelete: Cascade); the files leave the
// disk after the commit.
// Attendance, marks and fees will point at the student with onDelete:
// Restrict. A student with such records then can't be deleted (P2003,
// below): set them Inactive instead (BR-P6).
export async function deleteStudent(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const studentId = recordIdSchema.safeParse(id);
  if (!studentId.success) return { ok: false, error: m.deleteFailed };

  let removed: StoredFileRef[] | null;
  try {
    removed = await prisma.$transaction(async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId.data },
        select: {
          userId: true,
          imageFile: STORED,
          previousSchoolFile: STORED,
          documents: { select: { file: STORED } },
        },
      });
      if (!student) return null;
      const where = { studentId: studentId.data };
      await tx.studentDocument.deleteMany({ where });
      await tx.studentEnrollment.deleteMany({ where });
      await tx.student.delete({ where: { id: studentId.data } });
      const files = [
        ...(student.imageFile ? [student.imageFile] : []),
        ...(student.previousSchoolFile ? [student.previousSchoolFile] : []),
        ...student.documents.map((document) => document.file),
      ];
      await deleteFileRows(tx, files);
      await tx.user.delete({ where: { id: student.userId } });
      return files;
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2003") {
      return { ok: false, error: M.hasRecords, code: "IN_USE" };
    }
    logActionError("delete student", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === null) return gone(m, PATH);
  await removeStoredFiles(removed);
  revalidateLists();
  return { ok: true };
}

/**
 * The other students of a guardian, for the form's Siblings cards, with
 * their class and roll in the working session.
 */
export async function loadSiblings(
  guardianId: unknown,
  exceptStudentId: unknown,
): Promise<ActionResult<Sibling[]>> {
  await requireRole("admin");
  const guardian = recordIdSchema.safeParse(guardianId);
  const except =
    exceptStudentId === null
      ? { success: true as const, data: null }
      : recordIdSchema.safeParse(exceptStudentId);
  if (!guardian.success || !except.success) {
    return { ok: false, error: M.siblingsFailed };
  }
  try {
    const session = await getWorkingSession();
    return {
      ok: true,
      data: await listSiblings(guardian.data, except.data, session?.id ?? null),
    };
  } catch (error) {
    logActionError("load siblings", error);
    return { ok: false, error: M.siblingsFailed };
  }
}

const STORED = { select: { id: true, storageKey: true } } as const;

type ReadForm =
  | { ok: true; values: StudentValues; files: NewFile[] }
  | { ok: false; result: ActionResult<never> };

/**
 * The form's values, checked by the schema, and its chosen files, each read
 * and checked again by its whole content (BR-G5).
 */
async function readForm(
  formData: unknown,
  mode: StudentFormMode,
): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await studentSchema(mode).safeParseAsync(
    studentInputFrom(formData),
  );
  if (!parsed.success) {
    return {
      ok: false,
      result: checkFields(studentFieldErrors(parsed.error)),
    };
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
  if (values.attendedPreviously && values.previousSchoolFile) {
    const checked = await checkDocument(values.previousSchoolFile);
    if (!checked.ok) return refuse("previousSchoolFile", checked.error);
    files.push({ slot: { kind: "previousSchoolFile" }, file: checked.file });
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

/** The student's own columns, as the form gives them. */
function studentColumns(values: StudentValues) {
  return {
    admissionNo: values.admissionNo,
    firstName: values.firstName,
    lastName: values.lastName,
    arabicName: values.arabicName,
    dateOfBirth: fromIsoDate(values.dateOfBirth),
    admissionDate: fromIsoDate(values.admissionDate),
    gender: values.gender,
    religion: values.religion,
    bloodGroup: values.bloodGroup,
    studentCategoryId: values.studentCategoryId,
    departmentId: values.departmentId,
    guardianId: values.guardianId,
    status: values.status,
    attendedPreviously: values.attendedPreviously,
    // Unticked: the previous school's details are cleared.
    previousSchoolInfo: values.attendedPreviously
      ? values.previousSchoolInfo
      : null,
    mobile: values.mobile,
    emergencyContact: values.emergencyContact,
    email: values.email,
    residenceAddress: values.residenceAddress,
    placeOfBirth: values.placeOfBirth,
    nationality: values.nationality,
    cprNumber: values.cprNumber,
    spokenLanguage: values.spokenLanguage,
    idCertificate: values.idCertificate,
    healthStatus: values.healthStatus,
    rankInFamily: values.rankInFamily,
    siblingsCount: values.siblingsCount,
  };
}

/** The enrollment's class, section, shift and roll. */
function placement(values: StudentValues) {
  return {
    classId: values.classId,
    sectionId: values.sectionId,
    shiftId: values.shiftId,
    rollNo: values.rollNo,
  };
}

/**
 * Which chosen department, class-section, shift, category or guardian is no
 * longer offered; null when all are. `keep` holds the student's own on
 * edit.
 */
async function refusedChoices(
  values: StudentValues,
  keep?: Partial<KeptChoices>,
): Promise<FieldErrors | null> {
  const options = await studentFormOptions(keep);
  const choices: StudentChoices = {
    classes: options.classes,
    shiftIds: new Set(options.shifts.map((choice) => choice.id)),
    categoryIds: new Set(options.categories.map((choice) => choice.id)),
    departmentIds: new Set(options.departments.map((choice) => choice.id)),
    guardianIds: new Set(options.guardians.map((choice) => choice.id)),
  };
  const errors = choiceProblems(values, choices);
  return Object.keys(errors).length > 0 ? errors : null;
}

/**
 * Which unique value is already used by another student or user: Admission
 * No (BR-P1), Roll No in the class-section this session (BR-P1), email
 * (BR-P4: unique among all users) and, on create, the username and the
 * placeholder login email it gives. null when none is.
 */
async function conflicts(
  values: StudentValues,
  sessionId: number,
  self: { studentId: number; userId: string } | null,
  username: string | null,
): Promise<FieldErrors | null> {
  const notSelf = self ? { id: { not: self.studentId } } : {};
  const notSelfUser = self ? { id: { not: self.userId } } : {};
  const [admission, roll, emailUser, emailStudent, usernameUser, placeholder] =
    await Promise.all([
      // The collation (utf8mb4_unicode_ci) ignores case.
      prisma.student.findFirst({
        where: { admissionNo: values.admissionNo, ...notSelf },
        select: { id: true },
      }),
      prisma.studentEnrollment.findFirst({
        where: {
          sessionId,
          classId: values.classId,
          sectionId: values.sectionId,
          rollNo: values.rollNo,
          ...(self ? { studentId: { not: self.studentId } } : {}),
        },
        select: {
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      }),
      values.email
        ? prisma.user.findFirst({
            where: { email: values.email, ...notSelfUser },
            select: { id: true },
          })
        : null,
      values.email
        ? prisma.student.findFirst({
            where: { email: values.email, ...notSelf },
            select: { id: true },
          })
        : null,
      username
        ? prisma.user.findFirst({ where: { username }, select: { id: true } })
        : null,
      username && !values.email
        ? prisma.user.findFirst({
            where: { email: placeholderEmail(username) },
            select: { id: true },
          })
        : null,
    ]);
  const errors: FieldErrors = {};
  if (admission) errors.admissionNo = M.admissionNoTaken;
  if (roll) {
    errors.rollNo = rollNoTaken(
      values.rollNo,
      roll.class.name,
      roll.section.name,
    );
  }
  if (emailUser || emailStudent) errors.email = M.emailTaken;
  if (usernameUser || placeholder) errors.username = M.usernameTaken;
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
  previousSchoolFile?: number;
  documents: { name: string; fileId: number }[];
};

/** Creates the new files' rows: the student's links to them. */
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
      ids[slot.kind] = fileId;
    }
  }
  return ids;
}

async function createDocuments(
  tx: Prisma.TransactionClient,
  studentId: number,
  documents: FileIds["documents"],
): Promise<void> {
  if (documents.length === 0) return;
  await tx.studentDocument.createMany({
    data: documents.map((document) => ({ studentId, ...document })),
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
 * Every page that shows students: both lists with their details pages, and
 * both guardian lists (their Childs column).
 */
function revalidateLists(): void {
  revalidatePath(PATH, "layout");
  revalidatePath(TEACHER_STUDENTS_PATH.students, "layout");
  revalidatePath(STUDENTS_PATH.guardians);
  revalidatePath(TEACHER_STUDENTS_PATH.guardians);
}
