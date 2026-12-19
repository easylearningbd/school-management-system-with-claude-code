// Uploaded files on disk (PRD §8.1, BR-G5). They live under UPLOAD_DIR,
// outside public/, under random names, and are served only by
// /api/files/[id]. Every module with uploads (guardians, students, staff)
// uses these helpers.
//
// Replacing or deleting files, in this order, so a failure never loses the
// current file:
//   1. check everything, then write the new files (storeFiles);
//   2. in one transaction: create their rows (createFileRow), point the
//      record at them, delete the old rows;
//   3. after the commit, delete the old files (removeStoredFiles);
//   4. if the transaction fails, delete the new files instead.
import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  allowedDocumentType,
  detectDocumentType,
  detectImageType,
  DOCUMENT_LIMIT,
  type DocumentLimit,
  documentProblem,
  FILE_EXTENSION,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  imageProblem,
  type StoredFileType,
} from "@/lib/file-type";

/** The upload folder: UPLOAD_DIR, or uploads/ in the project folder. */
export function uploadDir(): string {
  // Known only at run time, so the build must not follow it: unmarked, the
  // bundler traces the whole project into the server output, uploads too.
  return path.resolve(
    /* turbopackIgnore: true */ process.env.UPLOAD_DIR || "uploads",
  );
}

// Only names this file makes are ever joined to the folder, so a stored key
// can never point outside it.
const STORAGE_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf|doc|docx)$/;

function storedPath(storageKey: string): string {
  if (!STORAGE_KEY.test(storageKey)) {
    throw new Error("Not a storage key made by uploads.ts");
  }
  return path.join(uploadDir(), storageKey);
}

/** A file that passed the checks, read into memory, not stored yet. */
export type CheckedFile = {
  bytes: Uint8Array;
  mimeType: StoredFileType;
  originalName: string;
};

/** A file written to disk, without its file row yet. */
export type StoredFile = {
  storageKey: string;
  mimeType: StoredFileType;
  originalName: string;
  sizeBytes: number;
};

type Checked = { ok: true; file: CheckedFile } | { ok: false; error: string };

/**
 * Checks an uploaded image (a photo) by content and size (BR-G5) and reads
 * it. The form ran the same check already; this one is the one that counts,
 * and it looks at the very bytes that will be stored.
 */
export async function checkImage(file: File): Promise<Checked> {
  // The quick check first, so a large non-image is never read whole.
  const problem = await imageProblem(file);
  if (problem) return { ok: false, error: problem };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectImageType(bytes);
  if (mimeType === null) return { ok: false, error: IMAGE_MESSAGES.type };
  if (bytes.byteLength > IMAGE_MAX_BYTES) {
    return { ok: false, error: IMAGE_MESSAGES.size };
  }
  return {
    ok: true,
    file: { bytes, mimeType, originalName: cleanName(file.name, "image") },
  };
}

/**
 * The same for a document: PDF, DOC, DOCX, JPG or PNG, at most 10 MB (or the
 * limit given: 5 MB for homework files).
 */
export async function checkDocument(
  file: File,
  limit: DocumentLimit = DOCUMENT_LIMIT,
): Promise<Checked> {
  const problem = await documentProblem(file, limit);
  if (problem) return { ok: false, error: problem };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectDocumentType(bytes, file.name);
  if (!allowedDocumentType(mimeType, limit)) {
    return { ok: false, error: limit.messages.type };
  }
  if (bytes.byteLength > limit.maxBytes) {
    return { ok: false, error: limit.messages.size };
  }
  return {
    ok: true,
    file: { bytes, mimeType, originalName: cleanName(file.name, "document") },
  };
}

/** The name the browser sent, for the file row only: never used on disk. */
function cleanName(name: string, fallback: string): string {
  const base = name.split(/[\\/]/).pop()?.trim() ?? "";
  return (base || fallback).slice(0, 255);
}

/**
 * Writes the files under new random names, each with its detected type's
 * extension. If one write fails, the ones already written are removed again
 * and the error is passed on.
 */
export async function storeFiles(
  files: readonly CheckedFile[],
): Promise<StoredFile[]> {
  if (files.length === 0) return [];
  await mkdir(uploadDir(), { recursive: true });
  const stored: StoredFile[] = [];
  try {
    for (const file of files) {
      const storageKey = `${randomUUID()}.${FILE_EXTENSION[file.mimeType]}`;
      // "wx": never overwrite a file, however unlikely a repeated name is.
      await writeFile(storedPath(storageKey), file.bytes, { flag: "wx" });
      stored.push({
        storageKey,
        mimeType: file.mimeType,
        originalName: file.originalName,
        sizeBytes: file.bytes.byteLength,
      });
    }
  } catch (error) {
    await removeStoredFiles(stored);
    throw error;
  }
  return stored;
}

/** The file row of a stored file, created inside the caller's transaction. */
export async function createFileRow(
  tx: Prisma.TransactionClient,
  file: StoredFile,
  uploadedById: string,
): Promise<number> {
  const row = await tx.uploadedFile.create({
    data: { ...file, uploadedById },
    select: { id: true },
  });
  return row.id;
}

/**
 * Deletes stored files from disk. A file that can't be deleted is logged by
 * its id (or key) only, nothing personal, and skipped: a stray file is better
 * than a save that fails after its commit.
 */
export async function removeStoredFiles(
  files: readonly { id?: number; storageKey: string }[],
): Promise<void> {
  for (const file of files) {
    try {
      await unlink(storedPath(file.storageKey));
    } catch (error) {
      const code: unknown = (error as { code?: unknown }).code;
      if (code === "ENOENT") continue;
      console.error("[uploads] could not delete a stored file:", {
        fileId: file.id,
        storageKey: file.id === undefined ? file.storageKey : undefined,
        code,
      });
    }
  }
}

/** A stored file's bytes, or null when the file is missing on disk. */
export async function readStoredFile(
  storageKey: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return new Uint8Array(await readFile(storedPath(storageKey)));
  } catch (error) {
    if ((error as { code?: unknown }).code === "ENOENT") return null;
    throw error;
  }
}

/** The class-section a homework is for, in its session. */
export type ClassSectionInSession = {
  sessionId: number;
  classId: number;
  sectionId: number;
};

/** What a stored file is used for: canViewFile() decides from this. */
export type FileUse = {
  /** A guardian's, father's or mother's photo. */
  guardianImage: boolean;
  /** The user id of the student whose photo this is, or null. */
  studentImageOf: string | null;
  /** A staff member's photo (A-48): only admins see it. */
  staffImage: boolean;
  /** A student's document or previous-school document, or a staff document. */
  document: boolean;
  /**
   * A homework's document (the teacher's file): the class-section and
   * session it is for, and whether the homework is Active. Never marked
   * `document`, which stays admin only.
   */
  homeworkDocument: (ClassSectionInSession & { active: boolean }) | null;
  /** The user id of the student whose submission or answer file this is. */
  submissionFileOf: string | null;
  /**
   * The user id of the student whose leave request this file is attached
   * to (A-42, S-08): only admins and that student see it.
   */
  leaveAttachmentOf: string | null;
};

/**
 * Whether a file is sent as a download, never shown in the page: every
 * document, a homework's and a leave request's too. Photos open inline.
 */
export function servedAsDownload(use: FileUse): boolean {
  return (
    use.document ||
    use.homeworkDocument !== null ||
    use.submissionFileOf !== null ||
    use.leaveAttachmentOf !== null
  );
}

export type ServedFile = {
  id: number;
  storageKey: string;
  mimeType: string;
  originalName: string;
  use: FileUse;
};

/** A file row and what uses it, or null for an unknown id. */
export async function findServedFile(id: number): Promise<ServedFile | null> {
  const file = await prisma.uploadedFile.findUnique({
    where: { id },
    select: {
      id: true,
      storageKey: true,
      mimeType: true,
      originalName: true,
      imageOfGuardian: { select: { id: true } },
      fatherImageOfGuardian: { select: { id: true } },
      motherImageOfGuardian: { select: { id: true } },
      imageOfStudent: { select: { userId: true } },
      previousSchoolFileOfStudent: { select: { id: true } },
      documentOfStudent: { select: { id: true } },
      imageOfStaff: { select: { id: true } },
      documentOfStaff: { select: { id: true } },
      documentOfHomework: {
        select: {
          sessionId: true,
          classId: true,
          sectionId: true,
          status: true,
        },
      },
      fileOfSubmission: { select: { student: { select: { userId: true } } } },
      fileOfAnswer: {
        select: {
          submission: { select: { student: { select: { userId: true } } } },
        },
      },
      attachmentOfLeaveRequest: {
        select: { student: { select: { userId: true } } },
      },
    },
  });
  if (!file) return null;
  const {
    imageOfGuardian,
    fatherImageOfGuardian,
    motherImageOfGuardian,
    imageOfStudent,
    previousSchoolFileOfStudent,
    documentOfStudent,
    imageOfStaff,
    documentOfStaff,
    documentOfHomework,
    fileOfSubmission,
    fileOfAnswer,
    attachmentOfLeaveRequest,
    ...served
  } = file;
  return {
    ...served,
    use: {
      guardianImage:
        imageOfGuardian !== null ||
        fatherImageOfGuardian !== null ||
        motherImageOfGuardian !== null,
      studentImageOf: imageOfStudent?.userId ?? null,
      staffImage: imageOfStaff !== null,
      document:
        previousSchoolFileOfStudent !== null ||
        documentOfStudent !== null ||
        documentOfStaff !== null,
      homeworkDocument:
        documentOfHomework === null
          ? null
          : {
              sessionId: documentOfHomework.sessionId,
              classId: documentOfHomework.classId,
              sectionId: documentOfHomework.sectionId,
              active: documentOfHomework.status === "ACTIVE",
            },
      submissionFileOf:
        fileOfSubmission?.student.userId ??
        fileOfAnswer?.submission.student.userId ??
        null,
      leaveAttachmentOf: attachmentOfLeaveRequest?.student.userId ?? null,
    },
  };
}
