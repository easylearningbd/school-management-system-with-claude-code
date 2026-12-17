// BR-E1 and BR-E4: the grading scale's rules. Pure, so the form, the server
// actions, the list page and (later) Results share them, and they are
// unit-tested. Percents are whole numbers 0-100 and a band includes both
// ends: A (70-79) and A+ (80-100) touch, they don't overlap.
import type { RecordStatusValue } from "@/lib/record";

export const PERCENT_MIN = 0;
export const PERCENT_MAX = 100;

/** marks_grade.name is VARCHAR(20); remarks VARCHAR(255). */
export const GRADE_NAME_MAX_LENGTH = 20;
export const REMARKS_MAX_LENGTH = 255;

/** The point is 0.00-5.00 (DECIMAL(3,2)), counted here in hundredths. */
const POINT_MAX_HUNDREDTHS = 500;

/** A grade as the band rules see it. */
export type GradeBand = {
  id: number;
  name: string;
  percentFrom: number;
  percentUpto: number;
  status: RecordStatusValue;
};

/** The range a grade will have, before it is saved. */
export type PercentRange = { percentFrom: number; percentUpto: number };

/**
 * A point as saved, "4.50", or null when it isn't a number from 0.00 to
 * 5.00 with at most 2 decimals. Whole hundredths only: no float maths, as
 * the column is a Decimal.
 */
export function normalizePoint(text: string): string | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  // A long run of digits is out of range anyway; it never reaches Number.
  if (whole.length > 3) return null;
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (hundredths > POINT_MAX_HUNDREDTHS) return null;
  const cents = String(hundredths % 100).padStart(2, "0");
  return `${Math.floor(hundredths / 100)}.${cents}`;
}

/** "75–85", or "90" when the range is one percent. */
export function formatRange(from: number, upto: number): string {
  return from === upto ? `${from}` : `${from}–${upto}`;
}

/**
 * BR-E1: the active grades whose band shares a whole percent with `range`
 * (both ends included), lowest band first. Inactive grades don't count, nor
 * does `exceptId`, the grade being edited.
 */
export function overlappingGrades<T extends GradeBand>(
  range: PercentRange,
  grades: readonly T[],
  exceptId?: number,
): T[] {
  return grades
    .filter(
      (grade) =>
        grade.status === "ACTIVE" &&
        grade.id !== exceptId &&
        grade.percentFrom <= range.percentUpto &&
        range.percentFrom <= grade.percentUpto,
    )
    .sort((a, b) => a.percentFrom - b.percentFrom || a.id - b.id);
}

/** "75–85 overlaps A (70–79) and A+ (80–100)." */
export function overlapMessage(
  range: PercentRange,
  clashes: readonly GradeBand[],
): string {
  const named = clashes.map(
    (grade) =>
      `${grade.name} (${formatRange(grade.percentFrom, grade.percentUpto)})`,
  );
  const list =
    named.length > 1
      ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}`
      : (named[0] ?? "");
  return `${formatRange(range.percentFrom, range.percentUpto)} overlaps ${list}.`;
}

/** A run of whole percents that no active grade covers. */
export type CoverageGap = { from: number; upto: number };

/**
 * BR-E1: the whole percents 0-100 that no ACTIVE grade covers, as runs in
 * order; empty when the scale covers everything.
 */
export function coverageGaps(grades: readonly GradeBand[]): CoverageGap[] {
  const covered = new Array<boolean>(PERCENT_MAX + 1).fill(false);
  for (const grade of grades) {
    if (grade.status !== "ACTIVE") continue;
    const from = Math.max(PERCENT_MIN, grade.percentFrom);
    const upto = Math.min(PERCENT_MAX, grade.percentUpto);
    for (let percent = from; percent <= upto; percent++) {
      covered[percent] = true;
    }
  }
  const gaps: CoverageGap[] = [];
  for (let percent = PERCENT_MIN; percent <= PERCENT_MAX; percent++) {
    if (covered[percent]) continue;
    const last = gaps.at(-1);
    if (last && last.upto === percent - 1) last.upto = percent;
    else gaps.push({ from: percent, upto: percent });
  }
  return gaps;
}

/** "Active grades don't cover: 33–34, 90." */
export function coverageMessage(gaps: readonly CoverageGap[]): string {
  const runs = gaps.map((gap) => formatRange(gap.from, gap.upto)).join(", ");
  return `Active grades don't cover: ${runs}.`;
}

/**
 * BR-E4, for Results: the grade of a percentage, which may have decimals
 * (79.5). It is the ACTIVE grade with the highest Percent From at or below
 * the percentage, so 79.5 falls in A (70–79), not in a gap before A+ (80).
 * Null below the lowest band.
 */
export function gradeForPercent<T extends GradeBand>(
  percent: number,
  grades: readonly T[],
): T | null {
  if (!Number.isFinite(percent)) return null;
  let found: T | null = null;
  for (const grade of grades) {
    if (grade.status !== "ACTIVE" || grade.percentFrom > percent) continue;
    if (
      found === null ||
      grade.percentFrom > found.percentFrom ||
      (grade.percentFrom === found.percentFrom && grade.id < found.id)
    ) {
      found = grade;
    }
  }
  return found;
}
