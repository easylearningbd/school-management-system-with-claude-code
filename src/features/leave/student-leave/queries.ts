// Reads for the student's own leave pages (S-07, S-08). The student comes
// from the signed-in user, never from the URL (CLAUDE.md §6); requests are
// theirs, in the current session.
import "server-only";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { listPage } from "@/lib/crud";
import { LEAVE_PATH } from "../entities";
import { LEAVE_ROW_SELECT, toLeaveRow } from "../rows";
import { leaveDays, type LeaveStatus } from "../rules";
import type { LeaveAttachment, LeaveChoice, LeaveRequestRow } from "../schemas";

export type MyStudent = {
  studentId: number;
  /** Enrolled this session, enrollment and student Active: may ask for leave. */
  enrolled: boolean;
};

/** The signed-in student's record, or null (a self-registered student has none). */
export async function getMyStudent(
  userId: string,
  sessionId: number,
): Promise<MyStudent | null> {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: {
      id: true,
      status: true,
      enrollments: {
        where: { sessionId, status: "ACTIVE" },
        select: { id: true },
      },
    },
  });
  if (!student) return null;
  return {
    studentId: student.id,
    enrolled: student.status === "ACTIVE" && student.enrollments.length > 0,
  };
}

/** One page of the student's own requests in the session, newest first. */
export function listMyLeaveRequests(
  studentId: number,
  sessionId: number,
  searchParams: SearchParams,
): Promise<ListPage<LeaveRequestRow>> {
  const where = { studentId, sessionId };
  return listPage(
    LEAVE_PATH.student.list,
    searchParams,
    () => prisma.leaveRequest.count({ where }),
    async ({ skip, take }) => {
      const rows = await prisma.leaveRequest.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: LEAVE_ROW_SELECT,
      });
      return rows.map(toLeaveRow);
    },
  );
}

/** The Active student leave types, by name, and the request's own (kept). */
export async function myLeaveTypes(
  keptId: number | null = null,
): Promise<LeaveChoice[]> {
  const types = await prisma.leaveType.findMany({
    where: {
      role: "STUDENT",
      OR: [{ status: "ACTIVE" }, ...(keptId === null ? [] : [{ id: keptId }])],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, status: true },
  });
  return types.map((type) => ({
    id: type.id,
    label: choiceLabel(type.name, type.status),
  }));
}

/** One of the student's own requests, as its page shows or edits it. */
export type MyLeaveRequest = {
  id: number;
  leaveTypeId: number;
  leaveType: string;
  /** "YYYY-MM-DD". */
  startDate: string;
  endDate: string;
  days: number;
  status: LeaveStatus;
  description: string;
  attachment: LeaveAttachment | null;
  /** Who approved or rejected it; null while pending. */
  approvedBy: string | null;
};

/**
 * The student's own request in the session, or null: another student's
 * request, another session's, or none at all look the same (404).
 */
export async function getMyLeaveRequest(
  studentId: number,
  sessionId: number,
  id: number,
): Promise<MyLeaveRequest | null> {
  const request = await prisma.leaveRequest.findFirst({
    where: { id, studentId, sessionId },
    select: {
      id: true,
      leaveTypeId: true,
      leaveType: { select: { name: true } },
      startDate: true,
      endDate: true,
      status: true,
      description: true,
      attachmentFile: { select: { id: true, originalName: true } },
      approvedBy: { select: { name: true } },
    },
  });
  if (!request) return null;
  const startDate = toIsoDate(request.startDate);
  const endDate = toIsoDate(request.endDate);
  return {
    id: request.id,
    leaveTypeId: request.leaveTypeId,
    leaveType: request.leaveType.name,
    startDate,
    endDate,
    days: leaveDays(startDate, endDate),
    status: request.status,
    description: request.description ?? "",
    attachment: request.attachmentFile && {
      id: request.attachmentFile.id,
      name: request.attachmentFile.originalName,
    },
    approvedBy: request.approvedBy?.name ?? null,
  };
}
