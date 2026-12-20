// Money as whole cents (CLAUDE.md §6: no float arithmetic on money). Typed
// text such as "120", "120.5" or "120.50" is read digit by digit into an
// integer number of cents; every amount the app keeps fits a DECIMAL(10,2)
// column, so at most 9,999,999,999 cents, far inside Number's exact
// integers. Prisma takes the "120.00" text as a Decimal; nothing here turns
// a fraction into a float.

/** The largest amount a DECIMAL(10,2) column holds: 99,999,999.99. */
export const MONEY_MAX_CENTS = 9_999_999_999;

/** Why typed text isn't a number with at most two decimals. */
export type HundredthsProblem =
  "required" | "invalid" | "negative" | "decimals" | "tooLarge";

/** Why typed text isn't an amount of money: also zero, or a minus sign. */
export type MoneyProblem =
  Exclude<HundredthsProblem, "negative"> | "notPositive";

export type Parsed<Problem> =
  { ok: true; value: number } | { ok: false; problem: Problem };

// More whole digits than this are too large for anything kept here; up to
// it, the hundredths stay exact integers (below 2^53).
const MAX_WHOLE_DIGITS = 13;

/**
 * Typed text as hundredths: "120" → 12000, "120.5" → 12050, "2.25" → 225.
 * Only digits, with an optional point and one or two decimals; a sign, an
 * exponent ("1e3"), a group separator or a bare point is refused. Leading
 * and trailing spaces are ignored.
 */
export function parseHundredths(text: string): Parsed<HundredthsProblem> {
  const value = text.trim();
  if (value === "") return { ok: false, problem: "required" };
  if (/^-\s*\d*\.?\d+$/.test(value)) return { ok: false, problem: "negative" };
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return { ok: false, problem: "invalid" };
  const [, digits = "", decimals = ""] = match;
  if (decimals.length > 2) return { ok: false, problem: "decimals" };
  const whole = digits.replace(/^0+(?=\d)/, "");
  if (whole.length > MAX_WHOLE_DIGITS)
    return { ok: false, problem: "tooLarge" };
  return {
    ok: true,
    value: Number(whole) * 100 + Number(decimals.padEnd(2, "0")),
  };
}

/**
 * An amount of money, more than 0 and at most 99,999,999.99, as whole
 * cents: "120" → 12000, "120.5" → 12050, "120.50" → 12050. "0", "-1",
 * "12.345", "1e3", "abc" and "100000000" are refused, each with its reason.
 */
export function parseMoney(text: string): Parsed<MoneyProblem> {
  const parsed = parseHundredths(text);
  if (!parsed.ok) {
    const { problem } = parsed;
    // A minus sign says the same as zero: the amount must be more than 0.
    return {
      ok: false,
      problem: problem === "negative" ? "notPositive" : problem,
    };
  }
  if (parsed.value === 0) return { ok: false, problem: "notPositive" };
  if (parsed.value > MONEY_MAX_CENTS) return { ok: false, problem: "tooLarge" };
  return parsed;
}

function wholeAndCents(cents: number): { whole: string; rest: string } {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error(`not a whole number of cents: ${cents}`);
  }
  return {
    whole: String(Math.floor(cents / 100)),
    rest: String(cents % 100).padStart(2, "0"),
  };
}

/** Whole cents as the plain decimal text Prisma saves: 12000 → "120.00". */
export function centsToText(cents: number): string {
  const { whole, rest } = wholeAndCents(cents);
  return `${whole}.${rest}`;
}

/** Whole cents as a list shows them: 120000 → "1,200.00", 0 → "0.00". */
export function formatMoney(cents: number): string {
  const { whole, rest } = wholeAndCents(cents);
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${rest}`;
}

/** Whole cents as the overview cards show them: 157500 → "$1,575.00". */
export function formatDollars(cents: number): string {
  return `$${formatMoney(cents)}`;
}

/**
 * A saved DECIMAL(…, 2) value (a Prisma Decimal, or its text) as whole
 * cents: read from its two-decimal text, never through a float.
 */
export function centsOf(
  value: { toFixed(digits: number): string } | string,
): number {
  const text = typeof value === "string" ? value : value.toFixed(2);
  const parsed = parseHundredths(text);
  if (!parsed.ok) throw new Error(`not a saved amount: ${text}`);
  return parsed.value;
}
