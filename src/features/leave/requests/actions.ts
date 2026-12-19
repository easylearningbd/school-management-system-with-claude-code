"use server";

// A-41/A-42 the Request Log: admin only (PRD §2.2; teachers have no leave
// pages, OQ-22). Each action checks the role, validates with the form's
// schema, and writes in one transaction that starts with the row locks
// (save.ts) and then checks what the schema can't: the student is
// actively enrolled in the chosen class-section of the working session
// (or is the request's own student, on edit), the leave type is usable
// (BR-L2), and no other Pending or Approved request shares a day (BR-L3).
// Days are counted here, never taken from the form. The admin sets the
// status directly (OQ-22); who decided it follows decisionAfterSave
// (BR-L4). An edit or delete may not take approved leave away from a date
// whose attendance already records Leave (BR-T5, the attendance guard).
// The attachment is stored on disk first and removed again if the save
// fails; a replaced or removed one goes after the commit.
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { fieldRefused, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  createFileRow,
  removeStoredFiles,
  type StoredFile,
} from "@/lib/uploads";
import { LEAVE_PATH, LEAVE_REQUEST_NOUNS } from "../entities";
import { firstLeaveAttendance } from "../on-leave";
import { refreshLeavePages } from "../revalidate";
import {
  decisionAfterSave,
  LEAVE_MESSAGES as M,
  type LeaveCover,
  leaveDays,
  type LeaveStatus,
  uncoveredRanges,
} from "../rules";
import {
  findOverlap,
  leaveTypeUsable,
  lockLeaveRequest,
  lockStudent,
  lockStudents,
  storeAttachment,
} from "../save";
import { leaveInputFrom } from "../schemas";
import {
  LEAVE_REQUEST_FIELDS,
  leaveRequestSchema,
  type LeaveRequestValues,
} from "./schemas";

const m = recordMessages(LEAVE_REQUEST_NOUNS);
const PATH = LEAVE_PATH.admin.requests;

type Db = Prisma.TransactionClient;
type Saved = ActionResult<{ id: number }>;
type Refused = ActionResult<never>;
type FileRef = { id: number; storageKey: string };

function refused(field: string, message: string): Refused {
  return fieldRefused(m, field, message);
}

type ReadForm =
  | { ok: true; values: LeaveRequestValues; attachment: StoredFile | null }
  | { ok: false; result: Refused };

/** The form's values, checked by the schema, and its attachment, stored. */
async function readForm(formData: unknown): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await leaveRequestSchema.safeParseAsync(
    leaveInputFrom(formData, [...LEAVE_REQUEST_FIELDS, "removeAttachment"]),
  );
  if (!parsed.success) return { ok: false, result: invalid(m, parsed.error) };
  const stored = await storeAttachment(parsed.data.attachment);
  if (!stored.ok) {
    return { ok: false, result: refused("attachment", stored.error) };
  }
  return { ok: true, values: parsed.data, attachment: stored.stored };
}

/**
 * The student's name, when they can have this request: actively enrolled
 * (enrollment and student Active) in the chosen class-section of the
 * session, or the request's own student (`keptId`), who stays even if no
 * longer enrolled. null otherwise.
 */
async function studentName(
  tx: Db,
  sessionId: number,
  values: LeaveRequestValues,
  keptId: number | null,
): Promise<string | null> {
  const student =
    values.studentId === keptId
      ? await tx.student.findUnique({
          where: { id: values.studentId },
          select: { firstName: true, lastName: true },
        })
      : (
          await tx.studentEnrollment.findFirst({
            where: {
              sessionId,
              classId: values.classId,
              sectionId: values.sectionId,
              studentId: values.studentId,
              status: "ACTIVE",
              student: { status: "ACTIVE" },
            },
            select: {
              student: { select: { firstName: true, lastName: true } },
            },
          })
        )?.student;
  return student ? `${student.firstName} ${student.lastName}` : null;
}

/**
 * The checks inside the transaction, after the locks: the student, the
 * leave type and the overlap. null when the save may go on.
 */
async function refusedValues(
  tx: Db,
  sessionId: number,
  values: LeaveRequestValues,
  kept: { id: number; studentId: number; leaveTypeId: number } | null,
): Promise<Refused | null> {
  const name = await studentName(
    tx,
    sessionId,
    values,
    kept?.studentId ?? null,
  );
  if (name === null) return refused("studentId", M.studentNotListed);
  if (
    !(await leaveTypeUsable(tx, values.leaveTypeId, kept?.leaveTypeId ?? null))
  ) {
    return refused("leaveTypeId", M.leaveTypeUnavailable);
  }
  const overlap = await findOverlap(
    tx,
    values.studentId,
    { start: values.startDate, end: values.endDate },
    kept?.id,
  );
  if (overlap) {
    return {
      ok: false,
      error: M.studentOverlap(name, overlap.start, overlap.end),
    };
  }
  return null;
}

/** A saved request as the attendance guard sees it. */
function coverOf(request: {
  studentId: number;
  status: LeaveStatus;
  startDate: Date;
  endDate: Date;
}): LeaveCover {
  return {
    studentId: request.studentId,
    status: request.status,
    start: toIsoDate(request.startDate),
    end: toIsoDate(request.endDate),
  };
}

/**
 * BR-T5's attendance guard, after the locks: refuses an edit (`after`) or
 * a delete (`after` null) that takes approved leave away from a date whose
 * daily or subject attendance records Leave. null when it may go on.
 */
async function attendanceRefused(
  tx: Db,
  before: LeaveCover,
  after: LeaveCover | null,
): Promise<Refused | null> {
  const date = await firstLeaveAttendance(
    tx,
    before.studentId,
    uncoveredRanges(before, after),
  );
  if (date === null) return null;
  const student = await tx.student.findUnique({
    where: { id: before.studentId },
    select: { firstName: true, lastName: true },
  });
  const name = student
    ? `${student.firstName} ${student.lastName}`
    : "This student";
  return { ok: false, error: M.attendanceRecordsLeave(name, date) };
}

/** The fields every save writes, as the database stores them. */
function requestData(values: LeaveRequestValues) {
  return {
    studentId: values.studentId,
    leaveTypeId: values.leaveTypeId,
    startDate: fromIsoDate(values.startDate),
    endDate: fromIsoDate(values.endDate),
    days: leaveDays(values.startDate, values.endDate),
    description: values.description,
    status: values.status,
  };
}

export async function createLeaveRequest(formData: unknown): Promise<Saved> {
  const { user } = await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };

  let attachment: StoredFile | null = null;
  try {
    const form = await readForm(formData);
    if (!form.ok) return form.result;
    const { values } = form;
    attachment = form.attachment;
    const stored = attachment;
    const result = await prisma.$transaction(async (tx): Promise<Saved> => {
      await lockStudent(tx, values.studentId);
      const problem = await refusedValues(tx, session.id, values, null);
      if (problem) return problem;
      const attachmentFileId = stored
        ? await createFileRow(tx, stored, user.id)
        : null;
      const request = await tx.leaveRequest.create({
        data: {
          ...requestData(values),
          ...decisionAfterSave(null, values.status, user.id, new Date()),
          sessionId: session.id,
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
    // The student or leave type was deleted meanwhile.
    if (prismaCode(error) === "P2003") {
      return refused("studentId", M.studentNotListed);
    }
    logActionError("create leave request", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateLeaveRequest(
  id: unknown,
  formData: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin");
  const requestId = recordIdSchema.safeParse(id);
  if (!requestId.success) return { ok: false, error: m.saveFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };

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
        const ownerId = await lockLeaveRequest(tx, requestId.data);
        if (ownerId === null) return "gone";
        // The request's own student too: a new student takes its days away.
        await lockStudents(tx, [ownerId, values.studentId]);
        const current = await tx.leaveRequest.findFirst({
          where: { id: requestId.data, sessionId: session.id },
          select: {
            studentId: true,
            leaveTypeId: true,
            status: true,
            startDate: true,
            endDate: true,
            approvedById: true,
            approvedAt: true,
            attachmentFile: { select: { id: true, storageKey: true } },
          },
        });
        if (!current) return "gone";
        const problem = await refusedValues(tx, session.id, values, {
          id: requestId.data,
          studentId: current.studentId,
          leaveTypeId: current.leaveTypeId,
        });
        if (problem) return problem;
        const inUse = await attendanceRefused(tx, coverOf(current), {
          studentId: values.studentId,
          status: values.status,
          start: values.startDate,
          end: values.endDate,
        });
        if (inUse) return inUse;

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
            ...decisionAfterSave(current, values.status, user.id, new Date()),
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
    if (code === "P2003") return refused("studentId", M.studentNotListed);
    logActionError("update leave request", error);
    return { ok: false, error: m.saveFailed };
  }
}

/**
 * Deletes a request of the working session: the request and its
 * attachment's file row in one transaction, the file on disk after the
 * commit. An approved request whose days hold Leave attendance stays
 * (BR-T5).
 */
export async function deleteLeaveRequest(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const requestId = recordIdSchema.safeParse(id);
  if (!requestId.success) return { ok: false, error: m.deleteFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };

  let removed: { file: FileRef | null } | Refused | "gone";
  try {
    removed = await prisma.$transaction(
      async (tx): Promise<{ file: FileRef | null } | Refused | "gone"> => {
        const ownerId = await lockLeaveRequest(tx, requestId.data);
        if (ownerId === null) return "gone";
        await lockStudent(tx, ownerId);
        const request = await tx.leaveRequest.findFirst({
          where: { id: requestId.data, sessionId: session.id },
          select: {
            studentId: true,
            status: true,
            startDate: true,
            endDate: true,
            attachmentFile: { select: { id: true, storageKey: true } },
          },
        });
        if (!request) return "gone";
        const inUse = await attendanceRefused(tx, coverOf(request), null);
        if (inUse) return inUse;
        await tx.leaveRequest.delete({ where: { id: requestId.data } });
        if (request.attachmentFile) {
          await tx.uploadedFile.delete({
            where: { id: request.attachmentFile.id },
          });
        }
        return { file: request.attachmentFile };
      },
    );
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    logActionError("delete leave request", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === "gone") return gone(m, PATH);
  if ("ok" in removed) return removed;
  if (removed.file) await removeStoredFiles([removed.file]);
  refreshLeavePages();
  return { ok: true };
}
