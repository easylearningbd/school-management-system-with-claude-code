// The Daily Attendance Report's read (A-39, T-15; OQ-20), shared by admins
// and teachers (OQ-21; OQ-2: teacherAttendanceScope). Session-scoped [S]:
// the working session's records. Callers check the role first.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { formatCalendarDate, fromIsoDate, toIsoDate } from "@/lib/format";
import { teacherAttendanceScope } from "@/lib/permissions";
import type { AttendanceEditorRole } from "../entities";
import { listAttendanceStudents } from "../queries";
import {
  classSectionText,
  daysInMonth,
  formatMonth,
  monthBounds,
  type StatusCounts,
} from "../rules";
import {
  type DetailsRow,
  detailsCounts,
  detailsRows,
  type ReportRecord,
  type ReportStudent,
  type ReportView,
  type ShortRow,
  shortRows,
  withRoll,
} from "./rules";
import type { ReportSearch } from "./schemas";

export type AttendanceReport = {
  view: ReportView;
  className: string;
  sectionName: string;
  /** "One (A)" */
  classSection: string;
  /** "19 Dec 2026" (Details View) or "December 2026" (Short View). */
  period: string;
  /** "2026-12-19" or "2026-12": the PDF's name. */
  periodKey: string;
  /** Short View: the month's days. */
  dayCount: number;
  /** Details View's rows (none in Short View). */
  details: DetailsRow[];
  /** Short View's rows (none in Details View). */
  short: ShortRow[];
  /** Details View's summary boxes. */
  counts: StatusCounts;
  /** The students on the report. */
  total: number;
  /** The Roll Number asked for, when no student has it. */
  missingRoll: number | null;
};

/** The records a teacher may see: their students' (OQ-2). */
function recordScope(
  role: AttendanceEditorRole,
  sessionId: number,
): Prisma.AttendanceWhereInput {
  if (role !== "teacher") return {};
  return {
    student: {
      enrollments: { some: { AND: [{ sessionId }, teacherAttendanceScope()] } },
    },
  };
}

/**
 * The report of a search. Its students: those whose records were saved
 * under this class-section (the stored class and section, BR-T1) for the
 * date or month, and the students it lists now (listAttendanceStudents)
 * with no record; by roll. A student moved away since keeps their records
 * here but has no roll in it.
 */
export async function getAttendanceReport(
  role: AttendanceEditorRole,
  sessionId: number,
  search: ReportSearch,
  names: { className: string; sectionName: string },
): Promise<AttendanceReport> {
  const { classId, sectionId } = search;
  const { first, last } = monthBounds(search.month);
  const date =
    search.view === "details"
      ? fromIsoDate(search.date)
      : { gte: fromIsoDate(first), lte: fromIsoDate(last) };
  const [listed, saved] = await Promise.all([
    listAttendanceStudents(role, sessionId, {
      classId,
      sectionId,
      departmentId: null,
    }),
    prisma.attendance.findMany({
      where: {
        AND: [
          { sessionId, classId, sectionId, date },
          recordScope(role, sessionId),
        ],
      },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      select: { studentId: true, date: true, status: true, note: true },
    }),
  ]);

  const students = new Map<number, ReportStudent>(
    listed.map((student) => [
      student.studentId,
      {
        studentId: student.studentId,
        name: student.name,
        rollNo: student.rollNo,
        admissionNo: student.admissionNo,
      },
    ]),
  );
  const others = [...new Set(saved.map((record) => record.studentId))].filter(
    (id) => !students.has(id),
  );
  if (others.length > 0) {
    const found = await prisma.student.findMany({
      where: { id: { in: others } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNo: true,
        // Their roll here, while they are still in this class-section.
        enrollments: {
          where: { sessionId, classId, sectionId },
          select: { rollNo: true },
        },
      },
    });
    for (const student of found) {
      students.set(student.id, {
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`,
        rollNo: student.enrollments[0]?.rollNo ?? null,
        admissionNo: student.admissionNo,
      });
    }
  }

  const records: ReportRecord[] = saved.map((record) => ({
    studentId: record.studentId,
    date: toIsoDate(record.date),
    status: record.status,
    note: record.note,
  }));
  const everyone = [...students.values()];
  const details =
    search.view === "details"
      ? withRoll(detailsRows(everyone, records), search.roll)
      : [];
  const short =
    search.view === "short"
      ? withRoll(shortRows(everyone, records, search.month), search.roll)
      : [];
  const total = search.view === "details" ? details.length : short.length;
  return {
    view: search.view,
    className: names.className,
    sectionName: names.sectionName,
    classSection: classSectionText(names.className, names.sectionName),
    period:
      search.view === "details"
        ? formatCalendarDate(fromIsoDate(search.date))
        : formatMonth(search.month),
    periodKey: search.view === "details" ? search.date : search.month,
    dayCount: daysInMonth(search.month),
    details,
    short,
    counts: detailsCounts(details),
    total,
    missingRoll: search.roll !== null && total === 0 ? search.roll : null,
  };
}
