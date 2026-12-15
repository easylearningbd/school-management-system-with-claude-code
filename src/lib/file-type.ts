// What an uploaded image really is (BR-G5), read from its first bytes, never
// from its name or the type the browser reports. Pure and free of Node APIs,
// so the form gives quick feedback with the same check the server runs again.
import * as z from "zod";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** The extension a stored file gets, from its detected type. */
export const IMAGE_EXTENSION: Record<ImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** BR-G5: an image is at most 2 MB. */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** What the file picker offers; the content check below decides. */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");

/**
 * Where the browser gets a stored file: /api/files/[id], which checks who
 * asks (canViewFile). Files are never public.
 */
export function fileUrl(fileId: number): string {
  return `/api/files/${fileId}`;
}

export const IMAGE_MESSAGES = {
  type: "Image must be a JPG, PNG or WEBP file",
  size: "Image must be 2 MB or smaller",
} as const;

/** How many leading bytes detectImageType reads. */
const SIGNATURE_LENGTH = 12;
const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// "RIFF", four bytes of length, then "WEBP".
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function hasAt(bytes: Uint8Array, offset: number, signature: number[]) {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

/** The image type the bytes start with, or null for anything else. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (hasAt(bytes, 0, JPEG)) return "image/jpeg";
  if (hasAt(bytes, 0, PNG)) return "image/png";
  if (hasAt(bytes, 0, RIFF) && hasAt(bytes, 8, WEBP)) return "image/webp";
  return null;
}

/**
 * Why an image file can't be used, or null when it can: the type first (a
 * text file renamed to .png is not a PNG, whatever its size), then the size.
 * Only the first bytes are read.
 */
export async function imageProblem(file: Blob): Promise<string | null> {
  const head = await file.slice(0, SIGNATURE_LENGTH).arrayBuffer();
  if (detectImageType(new Uint8Array(head)) === null) {
    return IMAGE_MESSAGES.type;
  }
  if (file.size > IMAGE_MAX_BYTES) return IMAGE_MESSAGES.size;
  return null;
}

/**
 * An optional image field of a form: nothing chosen, or a JPG, PNG or WEBP
 * file of at most 2 MB, checked by content. Async: run it with parseAsync.
 */
export const optionalImageSchema = z
  .instanceof(File, { error: IMAGE_MESSAGES.type })
  .optional()
  .superRefine(async (file, ctx) => {
    if (file === undefined) return;
    const problem = await imageProblem(file);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });
