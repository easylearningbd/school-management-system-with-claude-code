"use server";

// S-07/S-08 the student's own leave requests: students only. The student
// is the signed-in user's record, never an id sent from the page, and any
// status, student, class or section sent is dropped by the schema: a
// student's request is always PENDING, requested by themselves (BR-L4).
// They change or delete it only while it is still PENDING, checked inside
// the transaction after the row locks (save.ts), so an admin's decision
// made meanwhile wins. The overlap (BR-L3) and the leave type (BR-L2) are
// checked as on the admin's Request Log.
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { fieldRefused, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  createFileRow,
  removeStoredFiles,
  type StoredFile,
} from "@/lib/uploads";
import { LEAVE_PATH, LEAVE_REQUEST_NOUNS } from "../entities";
import { refreshLeavePages } from "../revalidate";
import { LEAVE_MESSAGES as M, leaveDays } from "../rules";
import {
  findOverlap,
  leaveTypeUsable,
  lockLeaveRequest,
  lockStudent,
  storeAttachment,
} from "../save";
import {
  leaveFields,
  leaveInputFrom,
  myLeaveRequestSchema,
  type MyLeaveRequestValues,
} from "../schemas";
import { getMyStudent, type MyStudent } from "./queries";

const m = recordMessages(LEAVE_REQUEST_NOUNS);
const PATH = LEAVE_PATH.student.list;
const FIELDS = Object.keys(leaveFields);

type Saved = ActionResult<{ id: number }>;
type Refused = ActionResult<never>;
type FileRef = { id: number; storageKey: string };

const ALREADY_REVIEWED: Refused = {
  ok: false,
  error: M.alreadyReviewed,
  code: "STALE",
};

type ReadForm =
  | { ok: true; values: MyLeaveRequestValues; attachment: StoredFile | null }
  | { ok: false; result: Refused };

/** The form's values, checked by the schema, and its attachment, stored. */
async function readForm(formData: unknown): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await myLeaveRequestSchema.safeParseAsync(
    leaveInputFrom(formData, FIELDS),
  );
  if (!parsed.success) return { ok: false, result: invalid(m, parsed.error) };
  const stored = await storeAttachment(parsed.data.attachment);
  if (!stored.ok) {
    return {
      ok: false,
      result: fieldRefused(m, "attachment", stored.error),
    };
  }
  return { ok: true, values: parsed.data, attachment: stored.stored };
}

type Me =
  | { ok: true; sessionId: number; student: MyStudent }
  | { ok: false; result: Refused };

/** The signed-in student and the current session. */
async function whoAmI(userId: string): Promise<Me> {
  const session = await getWorkingSession();
  if (!session) {
    return { ok: false, result: { ok: false, error: SESSION_MESSAGES.none } };
  }
  const student = await getMyStudent(userId, session.id);
  if (!student) {
    return { ok: false, result: { ok: false, error: M.notEnrolled } };
  }
  return { ok: true, sessionId: session.id, student };
}

/** The leave fields as the database stores them. */
function requestData(values: MyLeaveRequestValues) {
  return {
    leaveTypeId: values.leaveTypeId,
    startDate: fromIsoDate(values.startDate),
    endDate: fromIsoDate(values.endDate),
    days: leaveDays(values.startDate, values.endDate),
    description: values.description,
  };
}

/** BR-L2 and BR-L3, inside the transaction, after the locks. */
async function refusedValues(
  tx: Prisma.TransactionClient,
  studentId: number,
  values: MyLeaveRequestValues,
  kept: { id: number; leaveTypeId: number } | null,
): Promise<Refused | null> {
  if (
    !(await leaveTypeUsable(tx, values.leaveTypeId, kept?.leaveTypeId ?? null))
  ) {
    return fieldRefused(m, "leaveTypeId", M.leaveTypeUnavailable);
  }
  const overlap = await findOverlap(
    tx,
    studentId,
    { start: values.startDate, end: values.endDate },
    kept?.id,
  );
  return overlap
    ? { ok: false, error: M.ownOverlap(overlap.start, overlap.end) }
    : null;
}

export async function createMyLeaveRequest(formData: unknown): Promise<Saved> {
  const { user } = await requireRole("student");
  const me = await whoAmI(user.id);
  if (!me.ok) return me.result;
  if (!me.student.enrolled) return { ok: false, error: M.notEnrolled };
  const { studentId } = me.student;

  let attachment: StoredFile | null = null;
  try {
    const form = await readForm(formData);
    if (!form.ok) return form.result;
    const { values } = form;
    attachment = form.attachment;
    const stored = attachment;
    const result = await prisma.$transaction(async (tx): Promise<Saved> => {
      await lockStudent(tx, studentId);
      const problem = await refusedValues(tx, studentId, values, null);
      if (problem) return problem;
      const attachmentFileId = stored
        ? await createFileRow(tx, stored, user.id)
        : null;
      const request = await tx.leaveRequest.create({
        data: {
          ...requestData(values),
          sessionId: me.sessionId,
          studentId,
          status: "PENDING",
          attachmentFileId,
          requestedById: user.id,
          updatedById: user.id,
        },
        select: { id: true },
      });
      return { ok: true, data: { id: request.id } };
    });
    if (!result.ok) {
      await removeStoredFiles(attachment ? [attachment] : []);
      return result;
    }
    refreshLeavePages();
    return result;
  } catch (error) {
    await removeStoredFiles(attachment ? [attachment] : []);
    // The leave type was deleted meanwhile.
    if (prismaCode(error) === "P2003") {
      return fieldRefused(m, "leaveTypeId", M.leaveTypeUnavailable);
    }
    logActionError("create own leave request", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateMyLeaveRequest(
  id: unknown,
  formData: unknown,
): Promise<Saved> {
  const { user } = await requireRole("student");
  const requestId = recordIdSchema.safeParse(id);
  if (!requestId.success) return { ok: false, error: m.saveFailed };
  const me = await whoAmI(user.id);
  if (!me.ok) return me.result;
  const { studentId } = me.student;

  let attachment: StoredFile | null = null;
  let replaced: FileRef | null = null;
  try {
    const form = await readForm(formData);
    if (!form.ok) return form.result;
    const { values } = form;
    attachment = form.attachment;
    const stored = attachment;
    const result = await prisma.$transaction(
      async (tx): Promise<Saved | "gone"> => {
        if ((await lockLeaveRequest(tx, requestId.data)) === null)
          return "gone";
        await lockStudent(tx, studentId);
        // Someone else's request looks the same as none.
        const current = await tx.leaveRequest.findFirst({
          where: { id: requestId.data, studentId, sessionId: me.sessionId },
          select: {
            leaveTypeId: true,
            status: true,
            attachmentFile: { select: { id: true, storageKey: true } },
          },
        });
        if (!current) return "gone";
        if (current.status !== "PENDING") return ALREADY_REVIEWED;
        const problem = await refusedValues(tx, studentId, values, {
          id: requestId.data,
          leaveTypeId: current.leaveTypeId,
        });
        if (problem) return problem;

        const newFileId = stored
          ? await createFileRow(tx, stored, user.id)
          : null;
        const dropOld =
          current.attachmentFile !== null &&
          (stored !== null || values.removeAttachment);
        await tx.leaveRequest.update({
          where: { id: requestId.data },
          data: {
            ...requestData(values),
            updatedById: user.id,
            ...(stored ? { attachmentFileId: newFileId } : {}),
            ...(!stored && values.removeAttachment
              ? { attachmentFileId: null }
              : {}),
          },
        });
        if (dropOld && current.attachmentFile) {
          await tx.uploadedFile.delete({
            where: { id: current.attachmentFile.id },
          });
          replaced = current.attachmentFile;
        }
        return { ok: true, data: { id: requestId.data } };
      },
    );
    if (result === "gone") {
      await removeStoredFiles(attachment ? [attachment] : []);
      return gone(m, PATH);
    }
    if (!result.ok) {
      await removeStoredFiles(attachment ? [attachment] : []);
      return result;
    }
    // Committed: the replaced attachment is no longer used.
    if (replaced) await removeStoredFiles([replaced]);
    refreshLeavePages();
    return result;
  } catch (error) {
    await removeStoredFiles(attachment ? [attachment] : []);
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, PATH);
    if (code === "P2003") {
      return fieldRefused(m, "leaveTypeId", M.leaveTypeUnavailable);
    }
    logActionError("update own leave request", error);
    return { ok: false, error: m.saveFailed };
  }
}

/** Deletes the student's own Pending request, its attachment too. */
export async function deleteMyLeaveRequest(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("student");
  const requestId = recordIdSchema.safeParse(id);
  if (!requestId.success) return { ok: false, error: m.deleteFailed };
  const me = await whoAmI(user.id);
  if (!me.ok) return me.result;
  const { studentId } = me.student;

  let removed: FileRef | null | "gone" | "reviewed";
  try {
    removed = await prisma.$transaction(async (tx) => {
      if ((await lockLeaveRequest(tx, requestId.data)) === null) return "gone";
      const request = await tx.leaveRequest.findFirst({
        where: { id: requestId.data, studentId, sessionId: me.sessionId },
        select: {
          status: true,
          attachmentFile: { select: { id: true, storageKey: true } },
        },
      });
      if (!request) return "gone";
      if (request.status !== "PENDING") return "reviewed";
      await tx.leaveRequest.delete({ where: { id: requestId.data } });
      if (request.attachmentFile) {
        await tx.uploadedFile.delete({
          where: { id: request.attachmentFile.id },
        });
      }
      return request.attachmentFile;
    });
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    logActionError("delete own leave request", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === "gone") return gone(m, PATH);
  if (removed === "reviewed") return ALREADY_REVIEWED;
  if (removed) await removeStoredFiles([removed]);
  refreshLeavePages();
  return { ok: true };
}
