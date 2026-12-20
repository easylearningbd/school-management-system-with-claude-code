// A-45/A-46 Fees Master: the pure rules (BR-F1, OQ-14), shared by the form,
// the server actions and the list. Amounts are whole cents and percentages
// whole hundredths of a percent (2.5% = 250), so the fine is integer maths:
// nothing here holds money in a float.
import {
  centsToText,
  type HundredthsProblem,
  type MoneyProblem,
  parseHundredths,
  parseMoney,
} from "@/lib/money";

/** OQ-14: how the fine is worked out. It starts the day after the due date (BR-F2). */
export const FINE_TYPES = ["NONE", "PERCENTAGE", "FIXED"] as const;
export type FineTypeValue = (typeof FINE_TYPES)[number];

export const FINE_TYPE_LABEL: Record<FineTypeValue, string> = {
  NONE: "None",
  PERCENTAGE: "Percentage",
  FIXED: "Fixed",
};

/** A percentage fine is 1% to 100%, in hundredths of a percent. */
export const FINE_PERCENT_MIN = 100;
export const FINE_PERCENT_MAX = 10_000;

/**
 * The fine of a percentage, in whole cents: amount × percent ÷ 100, rounded
 * half up to the cent. `percent` is in hundredths of a percent (10% =
 * 1000, 2.5% = 250): 45.00 × 2.5% = 1.125 → 1.13. Every product stays
 * below 2^53 (99,999,999.99 × 100% = 10^14 hundredths of a cent).
 */
export function percentFine(amountCents: number, percent: number): number {
  if (
    !Number.isSafeInteger(amountCents) ||
    !Number.isSafeInteger(percent) ||
    amountCents < 0 ||
    percent < 0
  ) {
    throw new Error(
      "percentFine takes whole, non-negative cents and hundredths",
    );
  }
  return Math.floor((amountCents * percent + 5_000) / 10_000);
}

/** What a fees master saves for its fine, decided by its fine type. */
export type FineValues = {
  /** Hundredths of a percent; 0 unless the fine is a percentage. */
  percent: number;
  /** Whole cents; 0 when there is no fine. */
  fineCents: number;
};

/**
 * BR-F1 the saved fine fields: None 0 / 0; Percentage the percent and its
 * fine of the amount; Fixed 0 and the fixed amount. A value the fine type
 * doesn't use is never kept, so a fine amount sent with a percentage fine
 * is ignored and worked out again.
 */
export function fineValues(
  fineType: FineTypeValue,
  amountCents: number,
  percent: number | null,
  fixedCents: number | null,
): FineValues {
  if (fineType === "PERCENTAGE") {
    const value = percent ?? 0;
    return { percent: value, fineCents: percentFine(amountCents, value) };
  }
  if (fineType === "FIXED") return { percent: 0, fineCents: fixedCents ?? 0 };
  return { percent: 0, fineCents: 0 };
}

/** A percentage as the list shows it: no trailing zeros ("0", "10", "2.5"). */
export function formatPercent(hundredths: number): string {
  const whole = Math.floor(hundredths / 100);
  const rest = hundredths % 100;
  if (rest === 0) return String(whole);
  return `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}`;
}

export const FEES_MASTER_MESSAGES = {
  selectGroup: "Select a fees group",
  selectType: "Select a fees type",
  dueRequired: "Due Date is required",
  dateInvalid: "Enter a valid date",
  selectFineType: "Select a fine type",
  groupInactive: "This fees group is inactive",
  typeInactive: "This fees type is inactive",
  /** BR-F1: one fees master per session, group and type. */
  duplicate: (group: string, type: string, session: string) =>
    `${group} + ${type} already has a fees master in session ${session}.`,
  confirmDelete: (group: string, type: string) =>
    `Delete the fees master “${group} – ${type}”?`,
  /** Fees Assign copied it to students: it stays as they have it. */
  inUse: "This fees master is assigned to students and can't be deleted.",
  locked:
    "This fees master is assigned to students, so its group, type and amount can't change.",
} as const;

/** The parts of a fees master that students' fees were made from. */
export type LockedParts = {
  feesGroupId: number;
  feesTypeId: number;
  /** Whole cents. */
  amount: number;
};

/**
 * Which locked parts an edit would change, once students have fees of the
 * master: none may (its due date, fine and status still can).
 */
export function changedLockedParts(
  saved: LockedParts,
  edited: LockedParts,
): (keyof LockedParts)[] {
  return (["feesGroupId", "feesTypeId", "amount"] as const).filter(
    (part) => saved[part] !== edited[part],
  );
}

const AMOUNT_MESSAGES: Record<MoneyProblem, string> = {
  required: "Amount is required",
  invalid: "Amount must be a number",
  notPositive: "Amount must be greater than 0",
  decimals: "Amount can have at most 2 decimals",
  tooLarge: "Amount is too large",
};

const FINE_AMOUNT_MESSAGES: Record<MoneyProblem, string> = {
  required: "Fine Amount is required",
  invalid: "Fine Amount must be a number",
  notPositive: "Fine Amount must be greater than 0",
  decimals: "Fine Amount can have at most 2 decimals",
  tooLarge: "Fine Amount is too large",
};

const PERCENT_RANGE = "Percentage must be between 1 and 100";
const PERCENT_MESSAGES: Record<HundredthsProblem, string> = {
  required: "Percentage is required",
  invalid: "Percentage must be a number",
  negative: PERCENT_RANGE,
  decimals: "Percentage can have at most 2 decimals",
  tooLarge: PERCENT_RANGE,
};

/** A field's value (cents, or hundredths of a percent), or its message. */
export type FieldRead =
  { ok: true; value: number } | { ok: false; message: string };

function readMoney(
  text: string,
  messages: Record<MoneyProblem, string>,
): FieldRead {
  const parsed = parseMoney(text);
  return parsed.ok ? parsed : { ok: false, message: messages[parsed.problem] };
}

/** Amount ($): more than 0, at most 99,999,999.99, at most 2 decimals. */
export function readAmount(text: string): FieldRead {
  return readMoney(text, AMOUNT_MESSAGES);
}

/** A fixed fine's Fine Amount ($): the same limits as the amount. */
export function readFineAmount(text: string): FieldRead {
  return readMoney(text, FINE_AMOUNT_MESSAGES);
}

/** Percentage (%): 1 to 100, at most 2 decimals, in hundredths of a percent. */
export function readPercent(text: string): FieldRead {
  const parsed = parseHundredths(text);
  if (!parsed.ok)
    return { ok: false, message: PERCENT_MESSAGES[parsed.problem] };
  if (parsed.value < FINE_PERCENT_MIN || parsed.value > FINE_PERCENT_MAX) {
    return { ok: false, message: PERCENT_RANGE };
  }
  return parsed;
}

/**
 * The read-only Fine Amount of a percentage fine, as the form shows it
 * while the admin types: "12.00", or "" until both fields are valid.
 */
export function liveFineAmount(amount: string, percent: string): string {
  const cents = readAmount(amount);
  const hundredths = readPercent(percent);
  if (!cents.ok || !hundredths.ok) return "";
  return centsToText(percentFine(cents.value, hundredths.value));
}

// The list's search (?q=): the keyword, as typed, is in the group's name or
// the type's. Unlike the word-by-word searches of other lists, a name is
// matched whole: "Exam fees" finds the Exam fees group, not every type with
// "exam" in a group with "fees".
const SEARCH_MAX_LENGTH = 100;

/** The keyword from the list's URL, its spaces collapsed; "" for none. */
export function feesMasterSearchText(params: {
  [key: string]: string | string[] | undefined;
}): string {
  const value = Array.isArray(params.q) ? params.q[0] : params.q;
  return (value ?? "").slice(0, SEARCH_MAX_LENGTH).trim().replace(/\s+/g, " ");
}
