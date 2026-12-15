"use server";

// A-53/A-54 Guardian: admin only (PRD §2.2); teachers only read the list.
// Each action checks the role first, validates with the form's schema, then
// applies the rule that each mobile number belongs to one guardian, compared
// by its digits: the check says so first, and the unique index on
// phone_digits (P2002) has the last word.
//
// Photos (BR-G5) follow lib/uploads.ts: the new files are checked by content
// and written first; then one transaction creates their rows, links them and
// deletes the replaced rows; only after the commit are the replaced files
// deleted from disk. If the transaction fails, the new files are deleted.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { fieldRefused, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import {
  checkImage,
  createFileRow,
  removeStoredFiles,
  storeFiles,
  type CheckedFile,
  type StoredFile,
} from "@/lib/uploads";
import {
  GUARDIAN_NOUNS,
  STUDENTS_PATH,
  TEACHER_STUDENTS_PATH,
} from "../entities";
import {
  GUARDIAN_IMAGE_FIELDS,
  phoneDigits,
  type GuardianImageField,
} from "./rules";
import {
  GUARDIAN_MESSAGES,
  guardianInputFrom,
  guardianSchema,
  type GuardianValues,
} from "./schemas";

const m = recordMessages(GUARDIAN_NOUNS);
const PATH = STUDENTS_PATH.guardians;

type Saved = ActionResult<{ id: number }>;

/** The guardian's link to each photo, by the form's image field. */
const PHOTO_LINK = {
  image: { column: "imageFileId", relation: "imageFile" },
  fatherImage: { column: "fatherImageFileId", relation: "fatherImageFile" },
  motherImage: { column: "motherImageFileId", relation: "motherImageFile" },
} as const satisfies Record<GuardianImageField, object>;

type PhotoColumn = (typeof PHOTO_LINK)[GuardianImageField]["column"];

const STORED = { select: { id: true, storageKey: true } } as const;
const PHOTOS_SELECT = {
  imageFile: STORED,
  fatherImageFile: STORED,
  motherImageFile: STORED,
} as const;

type StoredFileRef = { id: number; storageKey: string };
type GuardianPhotos = Record<
  (typeof PHOTO_LINK)[GuardianImageField]["relation"],
  StoredFileRef | null
>;

type FormValues = Omit<GuardianValues, GuardianImageField>;
type NewImage = { field: GuardianImageField; image: CheckedFile };
type NewPhoto = { field: GuardianImageField; stored: StoredFile };

export async function createGuardian(formData: unknown): Promise<Saved> {
  const current = await requireRole("admin");
  const form = await readForm(formData);
  if (!form.ok) return form.result;
  const { values, images } = form;
  const digits = phoneDigits(values.phone);

  let photos: NewPhoto[] = [];
  try {
    if (await phoneTaken(digits)) return phoneRefused();
    photos = await writePhotos(images);
    const guardian = await prisma.$transaction(async (tx) => {
      const links = await createPhotoRows(tx, photos, current.user.id);
      return tx.guardian.create({
        data: { ...values, phoneDigits: digits, ...links },
        select: { id: true },
      });
    });
    revalidateLists();
    return { ok: true, data: { id: guardian.id } };
  } catch (error) {
    await removeStoredFiles(photos.map((photo) => photo.stored));
    if (prismaCode(error) === "P2002") return phoneRefused();
    logActionError("create guardian", error);
    return { ok: false, error: m.saveFailed };
  }
}

// A photo is replaced only when a new one is chosen; the others stay.
export async function updateGuardian(
  id: unknown,
  formData: unknown,
): Promise<Saved> {
  const current = await requireRole("admin");
  const guardianId = recordIdSchema.safeParse(id);
  if (!guardianId.success) return { ok: false, error: m.saveFailed };
  const form = await readForm(formData);
  if (!form.ok) return form.result;
  const { values, images } = form;
  const digits = phoneDigits(values.phone);

  let photos: NewPhoto[] = [];
  let replaced: StoredFileRef[] | null;
  try {
    if (await phoneTaken(digits, guardianId.data)) return phoneRefused();
    photos = await writePhotos(images);
    replaced = await prisma.$transaction(async (tx) => {
      // Read inside the transaction, so the rows deleted are the ones the
      // new photos replace.
      const old = await tx.guardian.findUnique({
        where: { id: guardianId.data },
        select: PHOTOS_SELECT,
      });
      if (!old) return null;
      const links = await createPhotoRows(tx, photos, current.user.id);
      await tx.guardian.update({
        where: { id: guardianId.data },
        data: { ...values, phoneDigits: digits, ...links },
      });
      const oldFiles = photos.flatMap((photo) => {
        const file = old[PHOTO_LINK[photo.field].relation];
        return file ? [file] : [];
      });
      await deleteFileRows(tx, oldFiles);
      return oldFiles;
    });
  } catch (error) {
    await removeStoredFiles(photos.map((photo) => photo.stored));
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2002") return phoneRefused();
    logActionError("update guardian", error);
    return { ok: false, error: m.saveFailed };
  }

  if (replaced === null) {
    await removeStoredFiles(photos.map((photo) => photo.stored));
    return gone(m, PATH);
  }
  // Committed: the replaced files are no longer used.
  await removeStoredFiles(replaced);
  revalidateLists();
  return { ok: true, data: { id: guardianId.data } };
}

// The guardian and its photos go together: the file rows in the same
// transaction, the files on disk after the commit. A guardian with students
// can't be deleted (BR-P3, BR-G3): checked first, and the foreign key
// (student.guardian_id, onDelete: Restrict, P2003) refuses it too.
export async function deleteGuardian(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const guardianId = recordIdSchema.safeParse(id);
  if (!guardianId.success) return { ok: false, error: m.deleteFailed };
  const hasStudents: ActionResult = {
    ok: false,
    error: GUARDIAN_MESSAGES.hasStudents,
    code: "IN_USE",
  };

  let removed: StoredFileRef[] | "in-use" | null;
  try {
    removed = await prisma.$transaction(async (tx) => {
      const guardian = await tx.guardian.findUnique({
        where: { id: guardianId.data },
        select: PHOTOS_SELECT,
      });
      if (!guardian) return null;
      const student = await tx.student.findFirst({
        where: { guardianId: guardianId.data },
        select: { id: true },
      });
      if (student) return "in-use";
      await tx.guardian.delete({ where: { id: guardianId.data } });
      const files = photoFilesOf(guardian);
      await deleteFileRows(tx, files);
      return files;
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2003") return hasStudents;
    logActionError("delete guardian", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === null) return gone(m, PATH);
  if (removed === "in-use") return hasStudents;
  await removeStoredFiles(removed);
  revalidateLists();
  return { ok: true };
}

type ReadForm =
  | { ok: true; values: FormValues; images: NewImage[] }
  | { ok: false; result: ActionResult<never> };

/**
 * The form's values, checked by the schema, and its chosen photos, each
 * read and checked again by its whole content (BR-G5).
 */
async function readForm(formData: unknown): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await guardianSchema.safeParseAsync(
    guardianInputFrom(formData),
  );
  if (!parsed.success) {
    return { ok: false, result: invalid(m, parsed.error) };
  }
  const { image, fatherImage, motherImage, ...values } = parsed.data;
  const files = { image, fatherImage, motherImage };
  const images: NewImage[] = [];
  for (const field of GUARDIAN_IMAGE_FIELDS) {
    const file = files[field];
    if (!file) continue;
    const checked = await checkImage(file);
    if (!checked.ok) {
      return { ok: false, result: fieldRefused(m, field, checked.error) };
    }
    images.push({ field, image: checked.file });
  }
  return { ok: true, values, images };
}

/** Writes the new photos to disk; each keeps the field it was chosen for. */
async function writePhotos(images: readonly NewImage[]): Promise<NewPhoto[]> {
  const stored = await storeFiles(images.map((item) => item.image));
  const photos: NewPhoto[] = [];
  stored.forEach((file, index) => {
    const item = images[index];
    if (item) photos.push({ field: item.field, stored: file });
  });
  return photos;
}

/** Creates the new photos' file rows: the guardian's links to them. */
async function createPhotoRows(
  tx: Prisma.TransactionClient,
  photos: readonly NewPhoto[],
  uploadedById: string,
): Promise<Partial<Record<PhotoColumn, number>>> {
  const links: Partial<Record<PhotoColumn, number>> = {};
  for (const photo of photos) {
    links[PHOTO_LINK[photo.field].column] = await createFileRow(
      tx,
      photo.stored,
      uploadedById,
    );
  }
  return links;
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

function photoFilesOf(guardian: GuardianPhotos): StoredFileRef[] {
  return GUARDIAN_IMAGE_FIELDS.flatMap((field) => {
    const file = guardian[PHOTO_LINK[field].relation];
    return file ? [file] : [];
  });
}

/** Whether another guardian has a mobile number with these digits. */
async function phoneTaken(digits: string, exceptId?: number): Promise<boolean> {
  const other = await prisma.guardian.findFirst({
    where: {
      phoneDigits: digits,
      ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  return other !== null;
}

function phoneRefused(): ActionResult<never> {
  return fieldRefused(m, "phone", GUARDIAN_MESSAGES.phoneTaken);
}

/** Both lists show guardians: the admin's and the teacher's. */
function revalidateLists(): void {
  revalidatePath(PATH);
  revalidatePath(TEACHER_STUDENTS_PATH.guardians);
}
