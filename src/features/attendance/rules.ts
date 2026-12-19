// Attendance rules (PRD §7.5 BR-T1-BR-T6; OQ-21, OQ-22, OQ-39): the
// statuses with their letters, labels and colours, a row's starting radio
// and its Leave radio (approved leave, BR-T5), counting them, the
// attendance percentage, the days of a month, the future-date check, and
// the pages' messages. Pure, so pages, forms and tests share them.
import { MONTH_NAMES } from "@/lib/format";

/** BR-T1: every status a record can hold, as the database stores it. */
export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "HALF_DAY",
  "HOLIDAY",
  "LEAVE",
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/**
 * The radios every row of the entry pages has, in the design's order (Daily
 * Attendance 2.png). HOLIDAY comes from the Holiday checkbox; LEAVE is a
 * fifth radio, only for a student on approved leave (BR-T5).
 */
export const ENTRY_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "HALF_DAY",
] as const;

export type EntryStatus = (typeof ENTRY_STATUSES)[number];

/** What a row can save: the four radios, and Leave (BR-T5). */
export const ROW_STATUSES = [...ENTRY_STATUSES, "LEAVE"] as const;

export type RowStatus = (typeof ROW_STATUSES)[number];

/** A status's colour, as the Badge tones name them. */
export type AttendanceTone =
  "success" | "warning" | "danger" | "info" | "neutral" | "primary";

/**
 * The letter of the report grids, the label and the colour of each status:
 * P green, L amber, A red, F blue (F for Half Day, as the report designs
 * write it), H grey. LEAVE uses the Leave letter of the HTML design.
 */
export const STATUS_INFO: Record<
  AttendanceStatus,
  { letter: string; label: string; tone: AttendanceTone }
> = {
  PRESENT: { letter: "P", label: "Present", tone: "success" },
  LATE: { letter: "L", label: "Late", tone: "warning" },
  ABSENT: { letter: "A", label: "Absent", tone: "danger" },
  HALF_DAY: { letter: "F", label: "Half Day", tone: "info" },
  HOLIDAY: { letter: "H", label: "Holiday", tone: "neutral" },
  LEAVE: { letter: "LV", label: "Leave", tone: "primary" },
};

/**
 * The reports' legend: "P Present · L Late · A Absent · F Half Day ·
 * H Holiday · LV Leave".
 */
export const LEGEND_STATUSES = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "HALF_DAY",
  "HOLIDAY",
  "LEAVE",
] as const satisfies readonly AttendanceStatus[];

export function isEntryStatus(status: string): status is EntryStatus {
  return (ENTRY_STATUSES as readonly string[]).includes(status);
}

/**
 * A row's radio when the grid opens (BR-T5): the saved status when a row
 * can hold it, never replaced; otherwise (no record yet, or a Holiday,
 * which the Holiday checkbox shows) Leave for a student on approved leave
 * that day, Present for the others.
 */
export function startingStatus(
  saved: AttendanceStatus | null,
  onLeave: boolean,
): RowStatus {
  if (saved !== null && (isEntryStatus(saved) || saved === "LEAVE")) {
    return saved;
  }
  return onLeave ? "LEAVE" : "PRESENT";
}

/**
 * Whether a row has the Leave radio: the student is on approved leave that
 * day, or Leave is already saved (shown as it is, not swapped for another
 * radio; saving it again needs the approved leave).
 */
export function offersLeave(row: {
  onLeave: boolean;
  status: RowStatus;
}): boolean {
  return row.onLeave || row.status === "LEAVE";
}

export type StatusCounts = Record<AttendanceStatus, number>;

/** How many records have each status. */
export function countByStatus(
  records: readonly { status: AttendanceStatus }[],
): StatusCounts {
  const counts: StatusCounts = {
    PRESENT: 0,
    LATE: 0,
    ABSENT: 0,
    HALF_DAY: 0,
    HOLIDAY: 0,
    LEAVE: 0,
  };
  for (const { status } of records) counts[status] += 1;
  return counts;
}

/**
 * The days that count: every day with a record except Holiday and Leave
 * (approved leave, OQ-22). The percentage divides by it; Student Details
 * shows it as Total.
 */
export function countedDays(counts: StatusCounts): number {
  let days = 0;
  for (const status of ATTENDANCE_STATUSES) {
    if (status !== "HOLIDAY" && status !== "LEAVE") days += counts[status];
  }
  return days;
}

/** The days the student came, whole or half: Student Details "Attended". */
export function attendedDays(counts: StatusCounts): number {
  return counts.PRESENT + counts.LATE + counts.HALF_DAY;
}

/** No day counts yet, so there is no percentage. */
export const NO_PERCENT = "—";

/**
 * The attendance percentage, everywhere it is shown (daily attendance
 * only, OQ-39): (P + L + 0.5 × F) ÷ (days with a record, Holiday and Leave
 * not counted: a day of approved leave is neither attended nor missed,
 * OQ-22) × 100, rounded half up to 2 decimals: "70.00%"; "—" when no day
 * counts. Worked in whole half-days and hundredths of a percent, so no
 * float rounding creeps in.
 */
export function attendancePercent(counts: StatusCounts): string {
  const days = countedDays(counts);
  if (days === 0) return NO_PERCENT;
  const halfDays = 2 * (counts.PRESENT + counts.LATE) + counts.HALF_DAY;
  // round(halfDays / (2 × days) × 10 000), half up.
  const hundredths = Math.floor((halfDays * 10_000 + days) / (2 * days));
  const whole = Math.floor(hundredths / 100);
  return `${whole}.${String(hundredths % 100).padStart(2, "0")}%`;
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Whether `value` is a month as "2027-02". */
export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

/** The number of days of a month: daysInMonth("2027-02") = 28. */
export function daysInMonth(month: string): number {
  const match = MONTH.exec(month);
  if (!match) throw new Error(`not a month: ${month}`);
  // Day 0 of the next month is this month's last day.
  return new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
}

/** A month as the reports write it: "2026-12" → "December 2026". */
export function formatMonth(month: string): string {
  const match = MONTH.exec(month);
  if (!match) throw new Error(`not a month: ${month}`);
  return `${MONTH_NAMES[Number(match[2]) - 1]} ${match[1]}`;
}

/** The month a calendar date is in: "2026-12-19" → "2026-12". */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** A month's first and last days: "2027-02" → 2027-02-01 and 2027-02-28. */
export function monthBounds(month: string): { first: string; last: string } {
  const days = daysInMonth(month);
  return {
    first: `${month}-01`,
    last: `${month}-${String(days).padStart(2, "0")}`,
  };
}

/**
 * The status of each day 1…N of `month` (index 0 is the 1st), null where
 * there is no record. Records of other months are left out.
 */
export function statusByDay(
  month: string,
  records: readonly { date: string; status: AttendanceStatus }[],
): (AttendanceStatus | null)[] {
  const days: (AttendanceStatus | null)[] = Array.from(
    { length: daysInMonth(month) },
    () => null,
  );
  for (const record of records) {
    if (monthOf(record.date) !== month) continue;
    days[Number(record.date.slice(8, 10)) - 1] = record.status;
  }
  return days;
}

/**
 * Whether a calendar date ("2026-12-20") is after `today` (BR-T2), both as
 * YYYY-MM-DD, today being todayAtSchool(): attendance can't be taken ahead.
 */
export function isFutureDate(date: string, today: string): boolean {
  return date > today;
}

/** "One (A)", as the tables write a class-section. */
export function classSectionText(className: string, sectionName: string) {
  return `${className} (${sectionName})`;
}

export const ATTENDANCE_MESSAGES = {
  selectClass: "Select a class",
  selectSection: "Select a section",
  selectSubject: "Select a subject",
  selectDate: "Select a date",
  dateInvalid: "Enter the date as YYYY-MM-DD",
  futureDate: "Date can't be in the future",
  statusInvalid: "Choose Present, Late, Absent or Half Day",
  leaveNotApproved: "Leave can be chosen only for students on approved leave.",
  noteTooLong: "Note can't be more than 255 characters",
  noRows: "There are no students to save.",
  alreadyTaken:
    "Attendance was already taken for this date. Submitting updates it.",
  noStudents: "No active students in this class and section.",
  holidayNeedsAllDepartments: "Clear Department to mark a holiday",
  notListed:
    "Some students are no longer in this class and section. Search again.",
  subjectNotOffered: "This subject isn't assigned to this class and section.",
  dailySaved: "Attendance saved successfully",
  subjectSaved: "Subject attendance saved successfully",
  saveFailed: "Attendance could not be saved. Try again.",
  selectMonth: "Select a month",
  monthInvalid: "Enter the month as YYYY-MM",
  futureMonth: "Month can't be in the future",
  pdfFailed: "We couldn't make the PDF. Please try again.",
  subjectHasAttendance: (subject: string, classSection: string) =>
    `${subject} has subject attendance in ${classSection} and can't be removed.`,
} as const;

// ---------------------------------------------------------------- Guards

/** A subject with subject attendance in a class-section (in one session). */
export type SubjectWithAttendance = { subjectId: number; subjectName: string };

/**
 * BR-G3: subject attendance is taken for the subjects of a class-section's
 * Subject Assign, so an edit or delete of the assign may not take away a
 * subject with subject attendance in that session. Names the first such
 * subject by name: "English has subject attendance in One (A) and can't be
 * removed."; null when none is left behind.
 */
export function subjectAttendanceLeftBehind(
  withAttendance: readonly SubjectWithAttendance[],
  keptSubjectIds: readonly number[],
  classSection: string,
): string | null {
  const [first] = withAttendance
    .filter((subject) => !keptSubjectIds.includes(subject.subjectId))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  return first === undefined
    ? null
    : ATTENDANCE_MESSAGES.subjectHasAttendance(first.subjectName, classSection);
}
