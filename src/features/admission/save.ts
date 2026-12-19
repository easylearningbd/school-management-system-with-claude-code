// Saving an online admission (P-03, BR-O2, BR-O3): the sender's IP hash,
// the rate limit's count, the files' checks and the year's next number.
import "server-only";
import { createHmac } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ADMISSION_DOCUMENT_LIMIT } from "@/lib/file-type";
import { type CheckedFile, checkDocument, checkImage } from "@/lib/uploads";
import {
  ADMISSION_FILE_KIND,
  ADMISSION_IMAGE_FIELDS,
  ADMISSION_RATE_WINDOW_MS,
  type AdmissionFileField,
  type AdmissionFileKind,
  applicationNumber,
} from "./rules";
import type { AdmissionValues } from "./schemas";

/**
 * The sender's IP as it is stored (BR-O3): HMAC-SHA256 under the app's
 * secret, so the address itself is never kept, nor guessed from the hash.
 */
export function hashIp(ip: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(ip).digest("hex");
}

/** How many applications this connection saved in the last hour. */
export function recentApplicationCount(
  ipHash: string,
  now: Date,
): Promise<number> {
  return prisma.onlineAdmission.count({
    where: {
      submittedIpHash: ipHash,
      createdAt: { gte: new Date(now.getTime() - ADMISSION_RATE_WINDOW_MS) },
    },
  });
}

/**
 * The year's next application number (BR-O2), inside the caller's
 * transaction: the counter row is created at 1 or incremented, and stays
 * locked until the commit, so two applications never share a number. A
 * deleted application's number is never given again. Two first
 * applications of a year may race to create the row: the loser fails with
 * P2002, and the caller tries once more.
 */
export async function nextApplicationNo(
  tx: Prisma.TransactionClient,
  year: number,
): Promise<string> {
  const counter = await tx.onlineAdmissionCounter.upsert({
    where: { year },
    create: { year, lastNo: 1 },
    update: { lastNo: { increment: 1 } },
    select: { lastNo: true },
  });
  return applicationNumber(year, counter.lastNo);
}

export type CheckedUpload = { kind: AdmissionFileKind; file: CheckedFile };

type CheckedUploads =
  | { ok: true; uploads: CheckedUpload[] }
  | { ok: false; field: AdmissionFileField; error: string };

/**
 * The chosen photos and document, checked by content and size (BR-G5) on
 * the very bytes that will be stored: photos as on the Student form (JPG,
 * PNG or WebP, 2 MB), the document PDF, JPG or PNG, 5 MB.
 */
export async function checkAdmissionFiles(
  values: Pick<AdmissionValues, AdmissionFileField>,
): Promise<CheckedUploads> {
  const uploads: CheckedUpload[] = [];
  for (const field of ADMISSION_IMAGE_FIELDS) {
    const file = values[field];
    if (!(file instanceof File)) continue;
    const checked = await checkImage(file);
    if (!checked.ok) return { ok: false, field, error: checked.error };
    uploads.push({ kind: ADMISSION_FILE_KIND[field], file: checked.file });
  }
  if (values.document instanceof File) {
    const checked = await checkDocument(
      values.document,
      ADMISSION_DOCUMENT_LIMIT,
    );
    if (!checked.ok) {
      return { ok: false, field: "document", error: checked.error };
    }
    uploads.push({ kind: ADMISSION_FILE_KIND.document, file: checked.file });
  }
  return { ok: true, uploads };
}
