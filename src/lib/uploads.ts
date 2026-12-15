// Uploaded files on disk (PRD §8.1, BR-G5). They live under UPLOAD_DIR,
// outside public/, under random names, and are served only by
// /api/files/[id]. Every module with uploads (guardians now; students and
// staff later) uses these helpers.
//
// Replacing or deleting files, in this order, so a failure never loses the
// current file:
//   1. check everything, then write the new files (storeImages);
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
  detectImageType,
  IMAGE_EXTENSION,
  IMAGE_MAX_BYTES,
  IMAGE_MESSAGES,
  imageProblem,
  type ImageType,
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
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

function storedPath(storageKey: string): string {
  if (!STORAGE_KEY.test(storageKey)) {
    throw new Error("Not a storage key made by uploads.ts");
  }
  return path.join(uploadDir(), storageKey);
}

/** An image that passed the checks, read into memory, not stored yet. */
export type CheckedImage = {
  bytes: Uint8Array;
  mimeType: ImageType;
  originalName: string;
};

/** An image written to disk, without its file row yet. */
export type StoredImage = {
  storageKey: string;
  mimeType: ImageType;
  originalName: string;
  sizeBytes: number;
};

/**
 * Checks an uploaded image by content and size (BR-G5) and reads it. The
 * form ran the same check already; this one is the one that counts, and it
 * looks at the very bytes that will be stored.
 */
export async function checkImage(
  file: File,
): Promise<{ ok: true; image: CheckedImage } | { ok: false; error: string }> {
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
    image: { bytes, mimeType, originalName: cleanName(file.name) },
  };
}

/** The name the browser sent, for the file row only: never used on disk. */
function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop()?.trim() ?? "";
  return (base || "image").slice(0, 255);
}

/**
 * Writes the images under new random names. If one write fails, the ones
 * already written are removed again and the error is passed on.
 */
export async function storeImages(
  images: readonly CheckedImage[],
): Promise<StoredImage[]> {
  if (images.length === 0) return [];
  await mkdir(uploadDir(), { recursive: true });
  const stored: StoredImage[] = [];
  try {
    for (const image of images) {
      const storageKey = `${randomUUID()}.${IMAGE_EXTENSION[image.mimeType]}`;
      // "wx": never overwrite a file, however unlikely a repeated name is.
      await writeFile(storedPath(storageKey), image.bytes, { flag: "wx" });
      stored.push({
        storageKey,
        mimeType: image.mimeType,
        originalName: image.originalName,
        sizeBytes: image.bytes.byteLength,
      });
    }
  } catch (error) {
    await removeStoredFiles(stored);
    throw error;
  }
  return stored;
}

/** The file row of a stored image, created inside the caller's transaction. */
export async function createFileRow(
  tx: Prisma.TransactionClient,
  image: StoredImage,
  uploadedById: string,
): Promise<number> {
  const row = await tx.uploadedFile.create({
    data: { ...image, uploadedById },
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

/** What a stored file is used for: canViewFile() decides from this. */
export type FileUse = {
  /** A guardian's, father's or mother's photo. */
  guardianImage: boolean;
};

export type ServedFile = {
  id: number;
  storageKey: string;
  mimeType: string;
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
      imageOfGuardian: { select: { id: true } },
      fatherImageOfGuardian: { select: { id: true } },
      motherImageOfGuardian: { select: { id: true } },
    },
  });
  if (!file) return null;
  const {
    imageOfGuardian,
    fatherImageOfGuardian,
    motherImageOfGuardian,
    ...served
  } = file;
  const guardianImage =
    imageOfGuardian !== null ||
    fatherImageOfGuardian !== null ||
    motherImageOfGuardian !== null;
  return { ...served, use: { guardianImage } };
}
