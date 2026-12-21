// A-34 Promote Students (BR-P9, OQ-37): the pure rules the page, the action
// and the tests share. The admin moves the ticked students of a class-section
// of the working session either within that session (SAME: the enrollment
// moves now) or into the next one (NEXT: a new enrollment, the old one kept).
// The result shown is information only (the from class-section's Final
// Exam); the admin decides who is promoted.
import type { BadgeTone } from "@/components/ui/badge";
import {
  ROLL_NO_MAX,
  ROLL_NO_MIN,
  rollNoTaken,
  STUDENT_MESSAGES,
} from "../students/rules";

/** SAME: the working session; NEXT: the following year. */
export const PROMOTE_TARGETS = ["SAME", "NEXT"] as const;
export type PromoteTarget = (typeof PROMOTE_TARGETS)[number];

export function isPromoteTarget(value: string): value is PromoteTarget {
  return (PROMOTE_TARGETS as readonly string[]).includes(value);
}

/** The exam type whose result the list shows (seeded by seed-exam.ts). */
export const PROMOTION_EXAM = "Final Exam";

/** At most this many students in one promotion (a class-section's size). */
export const PROMOTE_MAX_ROWS = 500;

const YEAR = /^\d{4}$/;

/**
 * The session after `name`: "2026" → "2027". Null unless the name is a
 * 4-digit year with a 4-digit year after it.
 */
export function nextSessionName(name: string): string | null {
  if (!YEAR.test(name)) return null;
  const next = Number(name) + 1;
  return next <= 9999 ? String(next) : null;
}

export type ClassSectionPair = { classId: number; sectionId: number };

export function isSameClassSection(
  a: ClassSectionPair,
  b: ClassSectionPair,
): boolean {
  return a.classId === b.classId && a.sectionId === b.sectionId;
}

/**
 * SAME can't keep the students where they are; NEXT may (a student repeats
 * the class in the next session). The message, or null.
 */
export function sameClassProblem(
  target: PromoteTarget,
  from: ClassSectionPair,
  to: ClassSectionPair,
): string | null {
  return target === "SAME" && isSameClassSection(from, to)
    ? PROMOTE_MESSAGES.sameClass
    : null;
}

// ---------------------------------------------------------------- Rolls

/** "Roll No 5 is entered twice". */
export function rollNoTwice(rollNo: number): string {
  return `Roll No ${rollNo} is entered twice`;
}

/**
 * A typed roll as the action reads it: the whole number, or the message
 * (required, or the student form's range message).
 */
export function parseRollNo(
  text: string,
): { ok: true; rollNo: number } | { ok: false; error: string } {
  const value = text.trim();
  if (value === "") return { ok: false, error: PROMOTE_MESSAGES.rollRequired };
  if (!/^\d{1,4}$/.test(value)) {
    return { ok: false, error: STUDENT_MESSAGES.rollNoInvalid };
  }
  const rollNo = Number(value);
  return rollNo >= ROLL_NO_MIN && rollNo <= ROLL_NO_MAX
    ? { ok: true, rollNo }
    : { ok: false, error: STUDENT_MESSAGES.rollNoInvalid };
}

/** The ids of the rows whose roll another selected row has too. */
export function repeatedRolls(
  rows: readonly { studentId: number; rollNo: number }[],
): Map<number, string> {
  const count = new Map<number, number>();
  for (const row of rows)
    count.set(row.rollNo, (count.get(row.rollNo) ?? 0) + 1);
  const errors = new Map<number, string>();
  for (const row of rows) {
    if ((count.get(row.rollNo) ?? 0) > 1) {
      errors.set(row.studentId, rollNoTwice(row.rollNo));
    }
  }
  return errors;
}

/**
 * BR-P1 in the target class-section: the rows whose roll an enrollment
 * there already has (`used`: roll → the student who has it), unless that
 * student is one of the rows (they leave it, or move with the others).
 */
export function takenRolls(
  rows: readonly { studentId: number; rollNo: number }[],
  used: ReadonlyMap<number, number>,
  target: { className: string; sectionName: string },
): Map<number, string> {
  const moving = new Set(rows.map((row) => row.studentId));
  const errors = new Map<number, string>();
  for (const row of rows) {
    const owner = used.get(row.rollNo);
    if (owner !== undefined && !moving.has(owner)) {
      errors.set(
        row.studentId,
        rollNoTaken(row.rollNo, target.className, target.sectionName),
      );
    }
  }
  return errors;
}

/** The field a row's roll message goes under, keyed by the student. */
export function rollField(studentId: number): string {
  return `roll.${studentId}`;
}

/** The student whose row `field` is (rollField), or null. */
export function studentOfRollField(field: string): number | null {
  const match = /^roll\.(\d+)$/.exec(field);
  return match ? Number(match[1]) : null;
}

/**
 * The page (1-based) of the first listed row that has a message: the list
 * opens there after a refused promotion. Null when none has.
 */
export function firstPageWithError(
  rowIds: readonly number[],
  errors: ReadonlyMap<number, string>,
  pageSize: number,
): number | null {
  const index = rowIds.findIndex((id) => errors.has(id));
  return index === -1 ? null : Math.floor(index / pageSize) + 1;
}

// ---------------------------------------------------------------- Results

export const PROMOTION_RESULTS = ["PASS", "FAIL", "PENDING"] as const;
export type PromotionResultValue = (typeof PROMOTION_RESULTS)[number];

/**
 * The Final Exam's answer for a student: Pass or Fail once every subject has
 * their marks (BR-E5), else Pending (also with no Final Exam at all).
 */
export function promotionResultOf(summary: {
  status: "none" | "incomplete" | "complete";
  result: "Pass" | "Fail" | null;
}): PromotionResultValue {
  if (summary.status !== "complete" || summary.result === null)
    return "PENDING";
  return summary.result === "Pass" ? "PASS" : "FAIL";
}

export const PROMOTION_RESULT_INFO: Record<
  PromotionResultValue,
  { label: string; tone: BadgeTone }
> = {
  PASS: { label: "Pass", tone: "success" },
  FAIL: { label: "Fail", tone: "danger" },
  PENDING: { label: "Pending", tone: "neutral" },
};

// ---------------------------------------------------------------- Words

export const PROMOTE_MESSAGES = {
  selectClass: "Select a class",
  selectSection: "Select a section",
  selectSession: "Select a session",
  sameClass: "Choose a different class or section",
  rollRequired: "Roll No is required",
  listChanged: "The student list has changed. Search again and retry.",
  selectStudents: "Tick at least one student",
  tooMany: `You can promote at most ${PROMOTE_MAX_ROWS} students at once`,
  sameHint: "Students move to the new class now.",
  promoteFailed: "We couldn't promote the students. Please try again.",
} as const;

/** "Session 2027 is inactive." */
export function sessionInactive(name: string): string {
  return `Session ${name} is inactive.`;
}

/** "2026 (Current)", or the name of a session that isn't current. */
export function sessionChoiceLabel(session: {
  name: string;
  isCurrent: boolean;
}): string {
  return session.isCurrent ? `${session.name} (Current)` : session.name;
}

/** The hint under Promote Session. */
export function targetHint(
  target: PromoteTarget,
  next: { name: string; isCurrent: boolean } | null,
): string | null {
  if (target === "SAME") return PROMOTE_MESSAGES.sameHint;
  if (next === null) return null;
  return next.isCurrent
    ? `Adds their ${next.name} class. ${next.name} is the current session, so students see it now.`
    : `Adds their ${next.name} class. Students see it when ${next.name} becomes the current session.`;
}

function students(count: number): string {
  return `${count} ${count === 1 ? "student" : "students"}`;
}

/** "Promote 12 students from One (A) to Two (B)?" (NEXT adds "in 2027"). */
export function confirmTitle(
  count: number,
  from: string,
  to: string,
  nextName: string | null,
): string {
  const where = nextName === null ? to : `${to} in ${nextName}`;
  return `Promote ${students(count)} from ${from} to ${where}?`;
}

/** "12 students promoted to Two (B)". */
export function promotedMessage(count: number, to: string): string {
  return `${students(count)} promoted to ${to}`;
}

/** "3 students already have a class in 2027 and aren't listed." */
export function alreadyEnrolledNote(count: number, nextName: string): string {
  return count === 1
    ? `1 student already has a class in ${nextName} and isn't listed.`
    : `${count} students already have a class in ${nextName} and aren't listed.`;
}

/** "12 of 14 selected". */
export function selectedLabel(selected: number, total: number): string {
  return `${selected} of ${total} selected`;
}

/** Promotion History: "One (A), Roll 5". */
export function placeLabel(
  className: string,
  sectionName: string,
  rollNo: number,
): string {
  return `${className} (${sectionName}), Roll ${rollNo}`;
}

/** Promotion History's Session: "2026", or "2026 → 2027" for NEXT. */
export function promotionSessionLabel(from: string, to: string): string {
  return from === to ? from : `${from} → ${to}`;
}
