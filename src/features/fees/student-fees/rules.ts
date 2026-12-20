// A student's fees (PRD §6 student_fee; BR-F2, BR-F3, BR-F4): the pure sums
// behind Fees Assign, Student Details ▸ Fees, the student's Fees page (S-04)
// and, later, Fees Collect. Everything is whole cents and ISO dates
// ("2026-12-21"): no money is ever held in a float.
import type { BadgeTone } from "@/components/ui/badge";
import { type FineTypeValue, percentFine } from "../masters/rules";

/** BR-F4: student_fee.status, the StudentFeeStatus enum. */
export const STUDENT_FEE_STATUSES = ["UNPAID", "PARTIAL", "PAID"] as const;
export type StudentFeeStatusValue = (typeof STUDENT_FEE_STATUSES)[number];

export const STUDENT_FEE_STATUS_LABEL: Record<StudentFeeStatusValue, string> = {
  UNPAID: "Unpaid",
  PARTIAL: "Partial",
  PAID: "Paid",
};

/** Unpaid red, Partial yellow, Paid green. */
export const STUDENT_FEE_STATUS_TONE: Record<StudentFeeStatusValue, BadgeTone> =
  { UNPAID: "danger", PARTIAL: "warning", PAID: "success" };

/** A student's fee as saved, in whole cents. */
export type FeeAmounts = {
  amount: number;
  discount: number;
  tax: number;
  paid: number;
  status: StudentFeeStatusValue;
};

/** The fine terms of the fee's fees master. */
export type FineTerms = {
  /** "2026-01-10" */
  dueDate: string;
  fineType: FineTypeValue;
  /** Hundredths of a percent (2.5% = 250); used by a percentage fine. */
  finePercent: number;
  /** Whole cents; used by a fixed fine. */
  fineAmount: number;
};

/** What a fee comes to today, in whole cents. */
export type FeeLine = { payable: number; fine: number; due: number };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkCents(...values: number[]): void {
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`not a whole, non-negative number of cents: ${value}`);
    }
  }
}

function checkDate(value: string): void {
  if (!ISO_DATE.test(value)) throw new Error(`not an ISO date: ${value}`);
}

/** BR-F3: Amount − Discount + Tax, never below 0. */
export function payableOf(
  fee: Pick<FeeAmounts, "amount" | "discount" | "tax">,
) {
  checkCents(fee.amount, fee.discount, fee.tax);
  return Math.max(0, fee.amount - fee.discount + fee.tax);
}

/** The fine starts the day after the due date (BR-F2): today is later. */
export function isOverdue(dueDate: string, today: string): boolean {
  checkDate(dueDate);
  checkDate(today);
  return today > dueDate;
}

/**
 * BR-F2: the fine, worked out when shown and never stored. A fee that isn't
 * PAID and is past its due date (school time) gets its master's fine: a
 * fixed fine's amount, or a percentage of the student's own amount (rounded
 * half up to the cent). A part-paid fee gets it too.
 */
export function fineOf(
  fee: Pick<FeeAmounts, "amount" | "status">,
  terms: FineTerms,
  today: string,
): number {
  checkCents(fee.amount, terms.fineAmount);
  if (fee.status === "PAID" || !isOverdue(terms.dueDate, today)) return 0;
  if (terms.fineType === "FIXED") return terms.fineAmount;
  if (terms.fineType === "PERCENTAGE") {
    return percentFine(fee.amount, terms.finePercent);
  }
  return 0;
}

/** A fee's Payable, Fine and Due today: Due = Payable + Fine − Paid, never below 0. */
export function feeLine(
  fee: FeeAmounts,
  terms: FineTerms,
  today: string,
): FeeLine {
  checkCents(fee.paid);
  const payable = payableOf(fee);
  const fine = fineOf(fee, terms, today);
  return { payable, fine, due: Math.max(0, payable + fine - fee.paid) };
}

/**
 * BR-F4: PAID when the payments cover the payable amount, PARTIAL when some
 * is paid, else UNPAID. Fees Collect sets the stored status with this rule.
 */
export function feeStatus(
  paid: number,
  payable: number,
): StudentFeeStatusValue {
  checkCents(paid, payable);
  if (paid >= payable) return "PAID";
  return paid > 0 ? "PARTIAL" : "UNPAID";
}

/** One fee's figures for the totals. */
export type FeeTotalsLine = {
  amount: number;
  discount: number;
  paid: number;
  fine: number;
  due: number;
};

/** The Fees Overview cards, in whole cents. */
export type FeeTotals = {
  fees: number;
  paid: number;
  due: number;
  discount: number;
  fine: number;
};

/** Total Fees = Σ Amount, Total Paid = Σ Paid, and so on (Fees Overview). */
export function feeTotals(lines: readonly FeeTotalsLine[]): FeeTotals {
  const totals: FeeTotals = { fees: 0, paid: 0, due: 0, discount: 0, fine: 0 };
  for (const line of lines) {
    checkCents(line.amount, line.discount, line.paid, line.fine, line.due);
    totals.fees += line.amount;
    totals.paid += line.paid;
    totals.due += line.due;
    totals.discount += line.discount;
    totals.fine += line.fine;
  }
  return totals;
}

/** A student's fee with its fees master's terms, as read from the database. */
export type StudentFeeRecord = FeeAmounts &
  FineTerms & {
    id: number;
    group: string;
    type: string;
  };

/** The fee with what it comes to today. */
export type StudentFeeLine = StudentFeeRecord & FeeLine;

/**
 * The student's fees as Student Details ▸ Fees and S-04 list them: by due
 * date (then type, then id), each with its Payable, Fine and Due today, and
 * the Fees Overview totals of them all.
 */
export function studentFeeLines(
  records: readonly StudentFeeRecord[],
  today: string,
): { lines: StudentFeeLine[]; totals: FeeTotals } {
  const lines = [...records]
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.type.localeCompare(b.type) ||
        a.id - b.id,
    )
    .map((record) => ({ ...record, ...feeLine(record, record, today) }));
  return { lines, totals: feeTotals(lines) };
}
