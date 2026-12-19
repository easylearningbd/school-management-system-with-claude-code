// A student's leave on their details page (A-55, T-18; Student Details
// Leave 2.png): the Leave tab's tiles and requests, and the top card's
// "<n> Leaves". The working session's requests only, as the Request Log
// lists them. The page has already checked the role, the student and the
// teacher scope; nothing here shows an attachment (admins and the student
// only, BR-G5).
import "server-only";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/format";
import { type ListPage, pageCount, type PageRequest } from "@/lib/pagination";
import {
  formatLeaveDates,
  type LeaveStatus,
  type LeaveSummary,
  summarizeLeave,
} from "./rules";

/** The student's requests in the session, counted by status. */
export async function studentLeaveSummary(
  studentId: number,
  sessionId: number | null,
): Promise<LeaveSummary> {
  if (sessionId === null) return summarizeLeave([]);
  const groups = await prisma.leaveRequest.groupBy({
    by: ["status"],
    where: { studentId, sessionId },
    _count: { _all: true },
    _sum: { days: true },
  });
  return summarizeLeave(
    groups.map((group) => ({
      status: group.status,
      requests: group._count._all,
      days: group._sum.days ?? 0,
    })),
  );
}

export type StudentLeaveRow = {
  id: number;
  /** "20 Dec 2026 – 22 Dec 2026" */
  dates: string;
  leaveType: string;
  days: number;
  status: LeaveStatus;
  requestedBy: string;
  /** null while pending (BR-L4). */
  approvedBy: string | null;
};

/**
 * One page of the student's requests in the session, newest first (as
 * the Request Log). A page past the end shows the last one.
 */
export async function studentLeaveHistory(
  studentId: number,
  sessionId: number | null,
  request: PageRequest,
): Promise<ListPage<StudentLeaveRow>> {
  if (sessionId === null) {
    return { rows: [], total: 0, ...request, page: 1, pageCount: 1 };
  }
  const where = { studentId, sessionId };
  const total = await prisma.leaveRequest.count({ where });
  const pages = pageCount(total, request.perPage);
  const page = Math.min(request.page, pages);
  const requests = await prisma.leaveRequest.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * request.perPage,
    take: request.perPage,
    select: {
      id: true,
      startDate: true,
      endDate: true,
      days: true,
      status: true,
      leaveType: { select: { name: true } },
      requestedBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
    },
  });
  return {
    rows: requests.map((row) => ({
      id: row.id,
      dates: formatLeaveDates(toIsoDate(row.startDate), toIsoDate(row.endDate)),
      leaveType: row.leaveType.name,
      days: row.days,
      status: row.status,
      requestedBy: row.requestedBy.name,
      approvedBy: row.approvedBy?.name ?? null,
    })),
    total,
    page,
    perPage: request.perPage,
    pageCount: pages,
  };
}
