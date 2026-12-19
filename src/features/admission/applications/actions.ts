"use server";

// A-35 Online Admission: admin only (PRD §2.2). Change status sets who
// decided it and when (set on Approved or Rejected, cleared on Pending;
// OQ-8: approving creates no student yet). Delete removes the
// application and its file rows in one transaction, then the stored files.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { gone, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { removeStoredFiles } from "@/lib/uploads";
import {
  ADMISSION_NOUNS,
  ADMISSION_PATH,
  admissionViewPath,
} from "../entities";
import { ADMISSION_MESSAGES as M, reviewOf } from "../rules";
import { changeStatusSchema } from "./schemas";

const m = recordMessages(ADMISSION_NOUNS);
const PATH = ADMISSION_PATH.list;

function refreshApplicationPages(id: number): void {
  revalidatePath(PATH);
  revalidatePath(admissionViewPath(id));
}

export async function changeOnlineAdmissionStatus(
  input: unknown,
): Promise<ActionResult> {
  const { user } = await requireRole("admin");
  const parsed = changeStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.statusFailed };
  const { id, status } = parsed.data;

  try {
    await prisma.onlineAdmission.update({
      where: { id },
      data: { status, ...reviewOf(status, user.id, new Date()) },
    });
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    logActionError("change online admission status", error);
    return { ok: false, error: M.statusFailed };
  }
  refreshApplicationPages(id);
  return { ok: true };
}

export async function deleteOnlineAdmission(
  id: unknown,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = recordIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: m.deleteFailed };
  const applicationId = parsed.data;

  let files: { id: number; storageKey: string }[] | null;
  try {
    files = await prisma.$transaction(async (tx) => {
      const application = await tx.onlineAdmission.findUnique({
        where: { id: applicationId },
        select: { files: { select: { id: true, storageKey: true } } },
      });
      if (!application) return null;
      await tx.onlineAdmissionFile.deleteMany({
        where: { onlineAdmissionId: applicationId },
      });
      await tx.onlineAdmission.delete({ where: { id: applicationId } });
      return application.files;
    });
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    logActionError("delete online admission", error);
    return { ok: false, error: m.deleteFailed };
  }
  if (files === null) return gone(m, PATH);
  // After the commit: a stray file is better than a lost application.
  await removeStoredFiles(files);
  // The View page of a deleted application leaves for the list by itself.
  revalidatePath(PATH);
  return { ok: true };
}
