// Leave rules (PRD §7 BR-L1-BR-L5, BR-T5, OQ-22): the days of a request,
// the overlap check, the date limits, how a request's dates and status are
// written, the days an edit or delete takes from approved leave (the
// attendance guard), and the pages' messages. Pure, so pages, forms and tests share
// them. Dates are calendar dates as "2026-12-20" (a date input's value).
import { CLASS_ROUTINE_MESSAGES } from "@/features/routines/class-routine/rules";
import { formatCalendarDate, fromIsoDate, toIsoDate } from "@/lib/format";

/** BR-L1: a request covers at most this many calendar days. */
export const MAX_LEAVE_DAYS = 60;

/** A request's description: at most this many characters. */
export const LEAVE_DESCRIPTION_MAX = 1000;

const DAY_MS = 86_400_000;

/**
 * BR-L1: the calendar days from Start to End, both counted: 20-22 Dec is
 * 3 days, one day is 1. Read as UTC midnights, so no time zone or summer
 * time shifts a day.
 */
export function leaveDays(start: string, end: string): number {
  return (
    Math.round(
      (fromIsoDate(end).getTime() - fromIsoDate(start).getTime()) / DAY_MS,
    ) + 1
  );
}

export type DateRange = { start: string; end: string };

/**
 * BR-L3: whether two ranges share a day. Touching ranges overlap (one ends
 * on the 22nd, the other starts on the 22nd); a range that starts the day
 * after another ends does not.
 */
export function overlaps(a: DateRange, b: DateRange): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** The calendar date `days` after `date` (before, when negative). */
function shiftDay(date: string, days: number): string {
  return toIsoDate(new Date(fromIsoDate(date).getTime() + days * DAY_MS));
}

/** Why Start and End can't be saved together, or null when they can. */
export function leaveDatesError(start: string, end: string): string | null {
  if (end < start) return LEAVE_MESSAGES.endBeforeStart;
  if (leaveDays(start, end) > MAX_LEAVE_DAYS) return LEAVE_MESSAGES.tooLong;
  return null;
}

/** "3 Days", "1 Day". */
export function dayCount(days: number): string {
  return `${days} ${days === 1 ? "Day" : "Days"}`;
}

/** "20 Dec 2026 – 22 Dec 2026", as the Leave tab and the messages write it. */
export function formatLeaveDates(start: string, end: string): string {
  return `${formatCalendarDate(fromIsoDate(start))} – ${formatCalendarDate(fromIsoDate(end))}`;
}

/** "20 Dec 2026 – 22 Dec 2026 / (3 Days)", as the request lists write it. */
export function formatLeaveRange(start: string, end: string): string {
  return `${formatLeaveDates(start, end)} / (${dayCount(leaveDays(start, end))})`;
}

/** A request's status, as the database stores it. */
export const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export function isLeaveStatus(value: string): value is LeaveStatus {
  return (LEAVE_STATUSES as readonly string[]).includes(value);
}

/** A status's colour, as the Badge tones name them. */
export type LeaveTone = "warning" | "success" | "danger";

/**
 * The status in the form's select ("Pending"), on the badges ("PENDING",
 * as Leave Request 2.png writes it) and its colour: Pending yellow,
 * Approved green, Rejected red.
 */
export const LEAVE_STATUS_INFO: Record<
  LeaveStatus,
  { label: string; badge: string; tone: LeaveTone }
> = {
  PENDING: { label: "Pending", badge: "PENDING", tone: "warning" },
  APPROVED: { label: "Approved", badge: "APPROVED", tone: "success" },
  REJECTED: { label: "Rejected", badge: "REJECTED", tone: "danger" },
};

/**
 * Who decided a request and when, after a save (Decisions): the admin who
 * set APPROVED or REJECTED, cleared when it goes back to PENDING. A save
 * that keeps the decided status keeps who decided it.
 */
export function decisionAfterSave(
  previous: {
    status: LeaveStatus;
    approvedById: string | null;
    approvedAt: Date | null;
  } | null,
  next: LeaveStatus,
  adminId: string,
  now: Date,
): { approvedById: string | null; approvedAt: Date | null } {
  if (next === "PENDING") return { approvedById: null, approvedAt: null };
  if (previous !== null && previous.status === next) {
    return {
      approvedById: previous.approvedById ?? adminId,
      approvedAt: previous.approvedAt ?? now,
    };
  }
  return { approvedById: adminId, approvedAt: now };
}

/** Whether a status blocks another request on the same days (BR-L3). */
export function blocksOverlap(status: LeaveStatus): boolean {
  return status === "PENDING" || status === "APPROVED";
}

/** A request as the attendance guard sees it: whose, which days, approved? */
export type LeaveCover = DateRange & {
  studentId: number;
  status: LeaveStatus;
};

/**
 * BR-T5's attendance guard: the days the request `before` covered as
 * approved leave that `after` no longer covers. All of them when it is
 * deleted (`after` null), stops being Approved, or moves to another
 * student; otherwise the days cut from either end. None when it wasn't
 * approved: only approved leave lets attendance record Leave, and no other
 * Pending or Approved request of the student shares a day (BR-L3), so these
 * days lose their leave.
 */
export function uncoveredRanges(
  before: LeaveCover,
  after: LeaveCover | null,
): DateRange[] {
  if (before.status !== "APPROVED") return [];
  const all = [{ start: before.start, end: before.end }];
  if (
    after === null ||
    after.status !== "APPROVED" ||
    after.studentId !== before.studentId ||
    !overlaps(before, after)
  ) {
    return all;
  }
  const ranges: DateRange[] = [];
  if (before.start < after.start) {
    ranges.push({ start: before.start, end: shiftDay(after.start, -1) });
  }
  if (after.end < before.end) {
    ranges.push({ start: shiftDay(after.end, 1), end: before.end });
  }
  return ranges;
}

/** One status's requests of a student in a session: how many, how many days. */
export type LeaveStatusTally = {
  status: LeaveStatus;
  requests: number;
  days: number;
};

/** The Leave tab's tiles and the top card's "<n> Leaves" (Part 6). */
export type LeaveSummary = {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  /** The days of the APPROVED requests: the top card's "<n> Leaves". */
  approvedDays: number;
};

export function summarizeLeave(
  tallies: readonly LeaveStatusTally[],
): LeaveSummary {
  const summary: LeaveSummary = {
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    approvedDays: 0,
  };
  for (const tally of tallies) {
    summary.total += tally.requests;
    if (tally.status === "APPROVED") {
      summary.approved += tally.requests;
      summary.approvedDays += tally.days;
    } else if (tally.status === "PENDING") {
      summary.pending += tally.requests;
    } else {
      summary.rejected += tally.requests;
    }
  }
  return summary;
}

export const LEAVE_MESSAGES = {
  selectClass: "Select a class",
  selectSection: "Select a section",
  selectStudent: "Select a student",
  selectLeaveType: "Select a leave type",
  selectStatus: "Select a status",
  startRequired: "Start Date is required",
  endRequired: "End Date is required",
  dateInvalid: "Enter the date as YYYY-MM-DD",
  endBeforeStart: "End Date can't be before Start Date",
  tooLong: `A leave request can be at most ${MAX_LEAVE_DAYS} days`,
  descriptionTooLong: `Description must be ${LEAVE_DESCRIPTION_MAX} characters or less`,
  studentNotListed:
    "This student is not enrolled in that class and section. Search again.",
  leaveTypeUnavailable: "This leave type is not available. Choose another.",
  alreadyReviewed: "This request was already reviewed, so it can't be changed.",
  /** S-07/S-08: no class this session, so no leave to ask for. */
  notEnrolled: CLASS_ROUTINE_MESSAGES.notEnrolled,
  created: "Leave request created successfully",
  updated: "Leave request updated successfully",
  deleted: "Leave request deleted successfully",
  submitted: "Leave request submitted successfully",
  saveFailed: "The leave request could not be saved. Try again.",
  deleteFailed: "The leave request could not be deleted. Try again.",
  notFound: "This leave request no longer exists.",
  /** The admin's overlap message names the student. */
  studentOverlap: (name: string, start: string, end: string) =>
    `${name} already has a pending or approved leave for ${formatLeaveDates(start, end)}.`,
  /** The student's own overlap message. */
  ownOverlap: (start: string, end: string) =>
    `You already have a pending or approved leave for ${formatLeaveDates(start, end)}.`,
  confirmDelete: (name: string, start: string, end: string) =>
    `Delete ${name}'s leave request for ${formatLeaveDates(start, end)}?`,
  /** BR-T5: the request's approved days hold Leave attendance. */
  attendanceRecordsLeave: (name: string, date: string) =>
    `Attendance already records Leave for ${name} on ${formatCalendarDate(fromIsoDate(date))}. Change that attendance first.`,
} as const;
