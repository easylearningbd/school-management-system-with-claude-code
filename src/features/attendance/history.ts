// A student's daily attendance on their details page (A-55, T-18; Student
// Details Attendance 2.png): the top card's percentage, the Attendance
// tab's tiles and its records. The working session's records only; daily
// attendance only (OQ-39). The page has already checked the role and the
// student.
import "server-only";
import { prisma } from "@/lib/db";
import { formatFullCalendarDate } from "@/lib/format";
import { type ListPage, pageCount, type PageRequest } from "@/lib/pagination";
import {
  attendancePercent,
  countByStatus,
  NO_PERCENT,
  STATUS_INFO,
  type StatusCounts,
} from "./rules";

export type AttendanceSummary = {
  counts: StatusCounts;
  /** "95.38%", or "—" when no day counts. */
  percent: string;
};

/** The student's records in the session, counted by status, and the %. */
export async function studentAttendanceSummary(
  studentId: number,
  sessionId: number | null,
): Promise<AttendanceSummary> {
  const counts = countByStatus([]);
  if (sessionId === null) return { counts, percent: NO_PERCENT };
  const groups = await prisma.attendance.groupBy({
    by: ["status"],
    where: { studentId, sessionId },
    _count: { _all: true },
  });
  for (const group of groups) counts[group.status] = group._count._all;
  return { counts, percent: attendancePercent(counts) };
}

export type AttendanceHistoryRow = {
  id: number;
  /** "Tuesday 1 December 2026" */
  date: string;
  /** "Present", "Holiday"… */
  status: string;
  note: string;
};

/**
 * One page of the student's records in the session, newest first. A page
 * past the end shows the last one.
 */
export async function studentAttendanceHistory(
  studentId: number,
  sessionId: number | null,
  request: PageRequest,
): Promise<ListPage<AttendanceHistoryRow>> {
  if (sessionId === null) {
    return { rows: [], total: 0, ...request, page: 1, pageCount: 1 };
  }
  const where = { studentId, sessionId };
  const total = await prisma.attendance.count({ where });
  const pages = pageCount(total, request.perPage);
  const page = Math.min(request.page, pages);
  const records = await prisma.attendance.findMany({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    skip: (page - 1) * request.perPage,
    take: request.perPage,
    select: { id: true, date: true, status: true, note: true },
  });
  return {
    rows: records.map((record) => ({
      id: record.id,
      date: formatFullCalendarDate(record.date),
      status: STATUS_INFO[record.status].label,
      note: record.note ?? "",
    })),
    total,
    page,
    perPage: request.perPage,
    pageCount: pages,
  };
}
