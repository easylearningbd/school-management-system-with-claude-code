// What an uploaded file really is (BR-G5), read from its first bytes, never
// from the type the browser reports. Images (photos) and documents have
// their own types and limits. Pure and free of Node APIs, so the form gives
// quick feedback with the same check the server runs again.
import * as z from "zod";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** A document (student documents): PDF, DOC, DOCX, JPG or PNG. */
export const DOCUMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Every type a stored file can have. */
export type StoredFileType = ImageType | DocumentType;

/** The extension a stored file gets, from its detected type. */
export const FILE_EXTENSION: Record<StoredFileType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
};

/** BR-G5: an image is at most 2 MB. */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** What the file picker offers; the content check below decides. */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");

/** BR-G5: a document is at most 10 MB. */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const DOCUMENT_ACCEPT = [
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
  ...DOCUMENT_TYPES,
].join(",");

/**
 * BR-G5: what one save may send. Each file has its own limit; together they
 * stay under the server's request limit (next.config.ts, 25 MB) with room
 * for the form's fields.
 */
export const SAVE_MAX_NEW_DOCUMENTS = 5;
export const SAVE_MAX_BYTES = 20 * 1024 * 1024;

/** The total size of the files a save sends. */
export function totalBytes(
  files: readonly (Blob | null | undefined)[],
): number {
  return files.reduce((sum, file) => sum + (file?.size ?? 0), 0);
}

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

export const DOCUMENT_MESSAGES = {
  type: "Document must be a PDF, DOC, DOCX, JPG or PNG file",
  size: "Document must be 10 MB or smaller",
} as const;

/**
 * The size limit of a kind of document, with its messages, and the types
 * it takes when not every document type (a leave attachment: no Word).
 */
export type DocumentLimit = {
  maxBytes: number;
  messages: { type: string; size: string };
  types?: readonly DocumentType[];
};

/** Student and staff documents (BR-G5). */
export const DOCUMENT_LIMIT: DocumentLimit = {
  maxBytes: DOCUMENT_MAX_BYTES,
  messages: DOCUMENT_MESSAGES,
};

/** Homework files (OQ-10): the teacher's document and the students' files. */
export const HOMEWORK_FILE_MAX_BYTES = 5 * 1024 * 1024;

export const HOMEWORK_FILE_MESSAGES = {
  type: DOCUMENT_MESSAGES.type,
  size: "Document must be 5 MB or smaller",
} as const;

export const HOMEWORK_FILE_LIMIT: DocumentLimit = {
  maxBytes: HOMEWORK_FILE_MAX_BYTES,
  messages: HOMEWORK_FILE_MESSAGES,
};

/** Leave request attachments (A-42, S-08): PDF, JPG or PNG, at most 5 MB. */
export const LEAVE_FILE_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const satisfies readonly DocumentType[];

export const LEAVE_FILE_LIMIT: DocumentLimit = {
  maxBytes: 5 * 1024 * 1024,
  messages: {
    type: "Attachment must be a PDF, JPG or PNG file",
    size: "Attachment must be 5 MB or smaller",
  },
  types: LEAVE_FILE_TYPES,
};

export const LEAVE_FILE_ACCEPT = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ...LEAVE_FILE_TYPES,
].join(",");

/**
 * An online admission's document (P-03): the same types as a leave
 * attachment, PDF, JPG or PNG, at most 5 MB.
 */
export const ADMISSION_DOCUMENT_LIMIT: DocumentLimit = {
  maxBytes: 5 * 1024 * 1024,
  messages: {
    type: "Document must be a PDF, JPG or PNG file",
    size: "Document must be 5 MB or smaller",
  },
  types: LEAVE_FILE_TYPES,
};

export const ADMISSION_DOCUMENT_ACCEPT = LEAVE_FILE_ACCEPT;

/** Whether a detected type is one the limit takes (every one by default). */
export function allowedDocumentType(
  type: DocumentType | null,
  limit: DocumentLimit,
): type is DocumentType {
  return type !== null && (limit.types?.includes(type) ?? true);
}

/** How many leading bytes the type checks read. */
const SIGNATURE_LENGTH = 12;
const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// "RIFF", four bytes of length, then "WEBP".
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
// "%PDF".
const PDF = [0x25, 0x50, 0x44, 0x46];
// An OLE compound file: Word 97-2003 .doc.
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
// A ZIP archive. A .docx is one, but so are .xlsx, .zip…: only one with a
// .docx name counts.
const ZIP = [0x50, 0x4b, 0x03, 0x04];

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
 * The document type the bytes start with, or null for anything else. A ZIP
 * counts as DOCX only when the file's name ends in .docx.
 */
export function detectDocumentType(
  bytes: Uint8Array,
  fileName: string,
): DocumentType | null {
  if (hasAt(bytes, 0, PDF)) return "application/pdf";
  if (hasAt(bytes, 0, OLE)) return "application/msword";
  if (hasAt(bytes, 0, ZIP) && /\.docx$/i.test(fileName.trim())) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (hasAt(bytes, 0, JPEG)) return "image/jpeg";
  if (hasAt(bytes, 0, PNG)) return "image/png";
  return null;
}

async function head(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, SIGNATURE_LENGTH).arrayBuffer());
}

/**
 * Why an image file can't be used, or null when it can: the type first (a
 * text file renamed to .png is not a PNG, whatever its size), then the size.
 * Only the first bytes are read.
 */
export async function imageProblem(file: Blob): Promise<string | null> {
  if (detectImageType(await head(file)) === null) return IMAGE_MESSAGES.type;
  if (file.size > IMAGE_MAX_BYTES) return IMAGE_MESSAGES.size;
  return null;
}

/**
 * The same for a document: the type by content, then the size, against the
 * limit of its kind (10 MB, or 5 MB for homework and leave; a leave
 * attachment is no Word file).
 */
export async function documentProblem(
  file: File,
  limit: DocumentLimit = DOCUMENT_LIMIT,
): Promise<string | null> {
  if (
    !allowedDocumentType(detectDocumentType(await head(file), file.name), limit)
  ) {
    return limit.messages.type;
  }
  if (file.size > limit.maxBytes) return limit.messages.size;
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

/** An optional document field of the given limit, checked by content. */
function optionalDocumentSchemaFor(limit: DocumentLimit) {
  return z
    .instanceof(File, { error: limit.messages.type })
    .optional()
    .superRefine(async (file, ctx) => {
      if (file === undefined) return;
      const problem = await documentProblem(file, limit);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    });
}

/**
 * An optional document field: nothing chosen, or a PDF, DOC, DOCX, JPG or
 * PNG of at most 10 MB, checked by content. Async: run it with parseAsync.
 */
export const optionalDocumentSchema = optionalDocumentSchemaFor(DOCUMENT_LIMIT);

/** The same for a homework file: at most 5 MB. */
export const optionalHomeworkFileSchema =
  optionalDocumentSchemaFor(HOMEWORK_FILE_LIMIT);

/** The same for a leave attachment: PDF, JPG or PNG, at most 5 MB. */
export const optionalLeaveFileSchema =
  optionalDocumentSchemaFor(LEAVE_FILE_LIMIT);

/** The same for an online admission's document: PDF, JPG or PNG, 5 MB. */
export const optionalAdmissionDocumentSchema = optionalDocumentSchemaFor(
  ADMISSION_DOCUMENT_LIMIT,
);
