// A-39 / T-15 Daily Attendance Report (PRD §4.3, OQ-20; Daily Attendance
// Report 2.png): its two views, its rows and the PDF's name. Pure, so the
// page, the sheet and the tests share them. Daily attendance only (OQ-39).
import { fileNamePart } from "@/features/routines/class-routine/rules";
import {
  attendancePercent,
  type AttendanceStatus,
  countByStatus,
  type StatusCounts,
  statusByDay,
} from "../rules";

/** Details View: one date, a row per student. Short View: a month's grid. */
export const REPORT_VIEWS = ["details", "short"] as const;
export type ReportView = (typeof REPORT_VIEWS)[number];

export const REPORT_VIEW_LABEL: Record<ReportView, string> = {
  details: "Details View",
  short: "Short View",
};

export function isReportView(value: string): value is ReportView {
  return (REPORT_VIEWS as readonly string[]).includes(value);
}

/** A student on the report. */
export type ReportStudent = {
  studentId: number;
  name: string;
  /**
   * Their roll in this class-section in the session; null when they are no
   * longer in it (moved since their records were saved).
   */
  rollNo: number | null;
  admissionNo: string;
};

/** A saved record of the period, its date as "2026-12-19". */
export type ReportRecord = {
  studentId: number;
  date: string;
  status: AttendanceStatus;
  note: string | null;
};

/** Details View: the student's record on the date, if any. */
export type DetailsRow = ReportStudent & {
  /** null: no record ("Not taken"). */
  status: AttendanceStatus | null;
  note: string;
};

/** Short View: the student's month, a status (or null) per day, and the %. */
export type ShortRow = ReportStudent & {
  days: (AttendanceStatus | null)[];
  /** attendancePercent of the month's records: "70.00%" or "—". */
  percent: string;
};

/** By roll (students without one last), then name, then id. */
export function byRoll(a: ReportStudent, b: ReportStudent): number {
  if (a.rollNo !== b.rollNo) {
    if (a.rollNo === null) return 1;
    if (b.rollNo === null) return -1;
    return a.rollNo - b.rollNo;
  }
  return a.name.localeCompare(b.name) || a.studentId - b.studentId;
}

function recordsByStudent(
  records: readonly ReportRecord[],
): Map<number, ReportRecord[]> {
  const byStudent = new Map<number, ReportRecord[]>();
  for (const record of records) {
    const list = byStudent.get(record.studentId) ?? [];
    list.push(record);
    byStudent.set(record.studentId, list);
  }
  return byStudent;
}

/** One row per student with their record on the date (one at most). */
export function detailsRows(
  students: readonly ReportStudent[],
  records: readonly ReportRecord[],
): DetailsRow[] {
  const byStudent = recordsByStudent(records);
  return [...students].sort(byRoll).map((student) => {
    const record = byStudent.get(student.studentId)?.[0];
    return {
      ...student,
      status: record?.status ?? null,
      note: record?.note ?? "",
    };
  });
}

/** The Details View's summary boxes: the statuses of its rows. */
export function detailsCounts(rows: readonly DetailsRow[]): StatusCounts {
  return countByStatus(
    rows.flatMap((row) => (row.status ? [{ status: row.status }] : [])),
  );
}

/** One row per student: each day of `month` and the month's percentage. */
export function shortRows(
  students: readonly ReportStudent[],
  records: readonly ReportRecord[],
  month: string,
): ShortRow[] {
  const byStudent = recordsByStudent(records);
  return [...students].sort(byRoll).map((student) => {
    const own = byStudent.get(student.studentId) ?? [];
    return {
      ...student,
      days: statusByDay(month, own),
      percent: attendancePercent(countByStatus(own)),
    };
  });
}

/** The rows of the Roll Number asked for; every row when none is. */
export function withRoll<Row extends { rollNo: number | null }>(
  rows: readonly Row[],
  roll: number | null,
): Row[] {
  return roll === null ? [...rows] : rows.filter((row) => row.rollNo === roll);
}

/**
 * The report as a file: "attendance-report-one-a-2026-12-19.pdf" (Details
 * View) or "attendance-report-one-a-2026-12.pdf" (Short View).
 */
export function reportPdfName(
  className: string,
  sectionName: string,
  period: string,
): string {
  return `attendance-report-${fileNamePart(className)}-${fileNamePart(sectionName)}-${period}.pdf`;
}

export const REPORT_MESSAGES = {
  selectView: "Select a view",
  rollInvalid: "Roll Number must be a whole number from 1 to 9999",
} as const;

/** "No student with roll 99 in One (A)." */
export function noStudentWithRoll(roll: number, classSection: string): string {
  return `No student with roll ${roll} in ${classSection}.`;
}
