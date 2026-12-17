// A-25 Examination Settings (PRD §4, BR-E4, BR-E7). Pure, so the form, the
// server action, the seed and the tests share them.

/** The setting row of the pass mark (the PRD first called it average_pass_mark). */
export const EXAM_PASS_MARK_KEY = "exam_pass_mark";

/** The pass mark when the row is missing, and the one the seed writes. */
export const DEFAULT_EXAM_PASS_MARK = 33;

/** The highest pass mark, in hundredths of a percent. */
const PASS_MARK_MAX_HUNDREDTHS = 100 * 100;

/**
 * A typed pass mark → the text to save, or null when it isn't a number from
 * 0 to 100 with at most two decimals. Trailing zeros go: "40.00" → "40",
 * "33.50" → "33.5". Worked out in whole hundredths, so 100.01 is never
 * rounded into range.
 */
export function normalizePassMark(text: string): string | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (hundredths > PASS_MARK_MAX_HUNDREDTHS) return null;
  const units = Math.floor(hundredths / 100);
  const cents = hundredths % 100;
  if (cents === 0) return String(units);
  return `${units}.${String(cents).padStart(2, "0").replace(/0$/, "")}`;
}

/**
 * The pass mark a saved value stands for. A missing row means the default;
 * so does a value that isn't a pass mark (only a hand edit of the table can
 * make one), so results never use a broken number.
 */
export function passMarkOf(value: string | null | undefined): number {
  const normalized = value == null ? null : normalizePassMark(value);
  return normalized === null ? DEFAULT_EXAM_PASS_MARK : Number(normalized);
}
