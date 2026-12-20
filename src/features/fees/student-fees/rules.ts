// A student's fees and their payments (PRD §6 student_fee, fee_payment;
// BR-F2, BR-F3, BR-F4): the pure sums behind Fees Assign, Fees Collect,
// Student Details ▸ Fees and the student's Fees page (S-04). Full payments
// only (OQ-12): one payment pays one fee in full. An unpaid fee has today's
// fine; a paid fee has the fine saved on its payment. Everything is whole
// cents and ISO dates ("2026-12-21"): no money is ever held in a float.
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

/** fee_payment.payment_method, the PaymentMethod enum. */
export const PAYMENT_METHODS = ["CASH", "ONLINE", "CHEQUE"] as const;
export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethodValue, string> = {
  CASH: "Cash",
  ONLINE: "Online Payment",
  CHEQUE: "Cheque",
};

/**
 * A fee's active (not reverted) payment, as saved, in whole cents: a copy
 * of what was paid, the fine of its payment date included.
 */
export type FeePaymentRecord = {
  id: number;
  amount: number;
  discount: number;
  tax: number;
  fine: number;
  /** Payable + Fine. */
  totalPaid: number;
  method: PaymentMethodValue;
  /** The transaction ID or cheque number; null for cash. */
  referenceNo: string | null;
  /** "2026-12-21" */
  paymentDate: string;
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

/** What a fee comes to, in whole cents: today's, or what its payment saved. */
export type FeeLine = {
  payable: number;
  fine: number;
  paid: number;
  due: number;
};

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
 * BR-F2: the fine of a payment made on `date`. On or before the due date
 * there is none; after it, the master's fine as it is now: a fixed fine's
 * amount, or a percentage of the student's own amount (rounded half up to
 * the cent).
 */
export function fineOn(
  fee: Pick<FeeAmounts, "amount">,
  terms: FineTerms,
  date: string,
): number {
  checkCents(fee.amount, terms.fineAmount, terms.finePercent);
  if (!isOverdue(terms.dueDate, date)) return 0;
  if (terms.fineType === "FIXED") return terms.fineAmount;
  if (terms.fineType === "PERCENTAGE") {
    return percentFine(fee.amount, terms.finePercent);
  }
  return 0;
}

/**
 * BR-F2: today's fine of a fee, worked out when shown and never stored: the
 * fine of paying it today (fineOn). A PAID fee has none here; its payment
 * keeps the fine it was paid with.
 */
export function fineOf(
  fee: Pick<FeeAmounts, "amount" | "status">,
  terms: FineTerms,
  today: string,
): number {
  if (fee.status === "PAID") return 0;
  return fineOn(fee, terms, today);
}

/**
 * A fee's Payable, Fine, Paid and Due: Due = Payable + Fine − Paid, never
 * below 0. With its active payment, the payment's saved figures (its fine
 * and total paid); otherwise today's fine.
 */
export function feeLine(
  fee: FeeAmounts,
  terms: FineTerms,
  today: string,
  payment: FeePaymentRecord | null = null,
): FeeLine {
  if (payment) {
    checkCents(payment.fine, payment.totalPaid);
    const payable = payableOf(payment);
    return {
      payable,
      fine: payment.fine,
      paid: payment.totalPaid,
      due: Math.max(0, payable + payment.fine - payment.totalPaid),
    };
  }
  checkCents(fee.paid);
  const payable = payableOf(fee);
  const fine = fineOf(fee, terms, today);
  return {
    payable,
    fine,
    paid: fee.paid,
    due: Math.max(0, payable + fine - fee.paid),
  };
}

/** What a payment of the fee on `paymentDate` comes to (Fees Collect). */
export type CollectionLine = { payable: number; fine: number; total: number };

/** Total = Payable + the fine of that date (BR-F2, BR-F3): paid in full. */
export function collectionLine(
  fee: Pick<FeeAmounts, "amount" | "discount" | "tax">,
  terms: FineTerms,
  paymentDate: string,
): CollectionLine {
  const payable = payableOf(fee);
  const fine = fineOn(fee, terms, paymentDate);
  return { payable, fine, total: payable + fine };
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

/**
 * The Fees Overview: Total Fees = Σ Amount, Total Discount = Σ Discount,
 * Total Fine = the saved fines of paid fees + today's fines of unpaid ones,
 * Total Paid = Σ the active payments' totals, Total Due = Σ (Payable +
 * today's fine) of unpaid fees. So Total Fees − Total Discount + Σ Tax +
 * Total Fine = Total Paid + Total Due.
 */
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

/**
 * A student's fee with its fees master's terms and its active payment (null
 * while unpaid), as read from the database.
 */
export type StudentFeeRecord = FeeAmounts &
  FineTerms & {
    id: number;
    group: string;
    type: string;
    payment: FeePaymentRecord | null;
  };

/** The fee with what it comes to (today's, or its payment's). */
export type StudentFeeLine = StudentFeeRecord & FeeLine;

/** One fee as a line: a paid fee shows what its payment saved. */
function lineOf(record: StudentFeeRecord, today: string): StudentFeeLine {
  const line = feeLine(record, record, today, record.payment);
  if (!record.payment) return { ...record, ...line };
  const { amount, discount, tax } = record.payment;
  return { ...record, amount, discount, tax, ...line };
}

/**
 * The student's fees as Fees Collect, Student Details ▸ Fees and S-04 list
 * them: by due date (then type, then id), each with its Payable, Fine, Paid
 * and Due, and the Fees Overview totals of them all.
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
    .map((record) => lineOf(record, today));
  return { lines, totals: feeTotals(lines) };
}

/** A reference longer than this is cut on S-04 ("#XT4OXRD7…"). */
const REFERENCE_SHOWN = 8;

/**
 * S-04's Details: "Cash", "Online Payment #XT4OXRD7…" or "Cheque #004512";
 * a long reference is cut (paymentReference has it whole).
 */
export function paymentDetails(
  payment: Pick<FeePaymentRecord, "method" | "referenceNo">,
): string {
  const label = PAYMENT_METHOD_LABEL[payment.method];
  const reference = payment.method === "CASH" ? null : payment.referenceNo;
  if (!reference) return label;
  const shown =
    reference.length > REFERENCE_SHOWN
      ? `${reference.slice(0, REFERENCE_SHOWN)}…`
      : reference;
  return `${label} #${shown}`;
}

/** The method and the whole reference: "Online Payment #XT4OXRD7KQ29". */
export function paymentReference(
  payment: Pick<FeePaymentRecord, "method" | "referenceNo">,
): string {
  const label = PAYMENT_METHOD_LABEL[payment.method];
  const reference = payment.method === "CASH" ? null : payment.referenceNo;
  return reference ? `${label} #${reference}` : label;
}
