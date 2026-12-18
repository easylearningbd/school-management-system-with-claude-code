// S-10 Attendance's read: the signed-in student's own daily attendance in
// the session (OQ-39: daily attendance only). The student comes from the
// session's user, never from the URL (CLAUDE.md §6). Callers check the
// role first.
import "server-only";
import { prisma } from "@/lib/db";
import {
  formatCalendarDate,
  formatWeekdayDate,
  fromIsoDate,
  toIsoDate,
} from "@/lib/format";
import {
  type AttendanceStatus,
  classSectionText,
  daysInMonth,
  formatMonth,
  monthBounds,
  statusByDay,
} from "../rules";
import type { ReportView } from "../report/rules";
import type { StudentSearch } from "./schemas";

/** A Details View row. */
export type StudentAttendanceRow = {
  /** "2026-12-19" */
  date: string;
  /** "Sat, 19 Dec 2026" */
  dateText: string;
  status: AttendanceStatus;
  note: string;
};

export type StudentAttendance = {
  name: string;
  admissionNo: string;
  /** Their class-section in the session: "One (A)". */
  classSection: string;
  view: ReportView;
  month: string;
  /** "January 2026", or the Details View's one day: "19 Dec 2026". */
  period: string;
  dayCount: number;
  /** Short View: each day of the month, null where there is no record. */
  days: (AttendanceStatus | null)[];
  /** Details View: the records, newest first. */
  rows: StudentAttendanceRow[];
};

/**
 * The attendance of the student whose login is `userId`, in `sessionId`,
 * for the search; null when they have no enrollment in it.
 */
export async function getStudentAttendance(
  userId: string,
  sessionId: number,
  search: StudentSearch,
): Promise<StudentAttendance | null> {
  const enrollment = await prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
        },
      },
    },
  });
  if (!enrollment) return null;

  const oneDay = search.view === "details" ? search.date : null;
  const { first, last } = monthBounds(search.month);
  const records = await prisma.attendance.findMany({
    where: {
      studentId: enrollment.student.id,
      sessionId,
      date: oneDay
        ? fromIsoDate(oneDay)
        : { gte: fromIsoDate(first), lte: fromIsoDate(last) },
    },
    orderBy: [{ date: "desc" }],
    select: { date: true, status: true, note: true },
  });
  const rows = records.map((record): StudentAttendanceRow => ({
    date: toIsoDate(record.date),
    dateText: formatWeekdayDate(record.date),
    status: record.status,
    note: record.note ?? "",
  }));
  return {
    name: `${enrollment.student.firstName} ${enrollment.student.lastName}`,
    admissionNo: enrollment.student.admissionNo,
    classSection: classSectionText(
      enrollment.class.name,
      enrollment.section.name,
    ),
    view: search.view,
    month: search.month,
    period: oneDay
      ? formatCalendarDate(fromIsoDate(oneDay))
      : formatMonth(search.month),
    dayCount: daysInMonth(search.month),
    days: oneDay ? [] : statusByDay(search.month, rows),
    rows: search.view === "details" ? rows : [],
  };
}
