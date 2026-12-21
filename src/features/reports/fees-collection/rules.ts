// A-61 Fees Collection (PRD §4.3 Reports ▸ Report; BR-F4): the active
// (not reverted) fee payments made from one date to another, both days
// included, from any session, with what each paid as saved on it, and the
// totals by payment method. Pure and in whole cents: the page reads the
// payments, this checks the dates, orders and adds up.
import { classSectionText } from "@/features/attendance/rules";
import {
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
  type PaymentMethodValue,
  payableOf,
} from "@/features/fees/student-fees/rules";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import { formatCalendarDate, fromIsoDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { NAME_ORDER } from "../rules";

export const FEES_COLLECTION_MESSAGES = {
  fromRequired: "From date is required",
  toRequired: "To date is required",
  dateInvalid: "Enter a valid date",
  toBeforeFrom: "To date can't be before From date",
  rangeTooLong: "The date range can be at most 1 year",
  toFuture: "To date can't be in the future",
} as const;

/** The longest range, both days counted: a year, a leap year's too. */
export const MAX_RANGE_DAYS = 366;

const DAY_MS = 86_400_000;

/** The days from `from` to `to`, both counted: 1–31 Dec is 31. */
export function rangeDays(from: string, to: string): number {
  return (
    Math.round(
      (fromIsoDate(to).getTime() - fromIsoDate(from).getTime()) / DAY_MS,
    ) + 1
  );
}

/** The default range: the 1st of this month to today (school time). */
export function defaultRange(today: string): { from: string; to: string } {
  return { from: `${today.slice(0, 8)}01`, to: today };
}

/**
 * Why a From–To range can't be reported, per field (none when it can):
 * both dates are needed and real, To not after today, not before From,
 * and at most MAX_RANGE_DAYS days.
 */
export function dateRangeIssues(
  from: string,
  to: string,
  today: string,
): { from?: string; to?: string } {
  const M = FEES_COLLECTION_MESSAGES;
  const issues: { from?: string; to?: string } = {};
  if (from === "") issues.from = M.fromRequired;
  else if (!isCalendarDate(from)) issues.from = M.dateInvalid;
  if (to === "") issues.to = M.toRequired;
  else if (!isCalendarDate(to)) issues.to = M.dateInvalid;
  if (issues.from || issues.to) return issues;
  if (to > today) return { to: M.toFuture };
  if (to < from) return { to: M.toBeforeFrom };
  if (rangeDays(from, to) > MAX_RANGE_DAYS) return { to: M.rangeTooLong };
  return {};
}

/** A payment as read for the report, in whole cents and ISO dates. */
export type CollectedPaymentRecord = {
  id: number;
  /** "2026-12-05" */
  paymentDate: string;
  studentName: string;
  admissionNo: string;
  /** The fee's fees assign's class and section. */
  className: string;
  sectionName: string;
  feesType: string;
  method: PaymentMethodValue;
  referenceNo: string | null;
  amount: number;
  discount: number;
  tax: number;
  fine: number;
  totalPaid: number;
};

/** A payment with its Amount: Amount − Discount + Tax, as paid. */
export type CollectedPaymentLine = CollectedPaymentRecord & { payable: number };

/** One payment method's line of the "By payment method" table. */
export type MethodTotal = {
  method: PaymentMethodValue;
  count: number;
  total: number;
};

/** The summary, in whole cents. */
export type CollectionTotals = {
  /** Σ Amount (Amount − Discount + Tax). */
  amount: number;
  /** Σ the saved fines. */
  fine: number;
  /** Σ total_paid: Grand Total Collected. */
  total: number;
  /** Cash, Online Payment, Cheque: each with its count and Σ total_paid. */
  byMethod: MethodTotal[];
};

/** Payment date (newest first), student, then the order they were saved. */
function reportOrder(
  a: CollectedPaymentRecord,
  b: CollectedPaymentRecord,
): number {
  return (
    b.paymentDate.localeCompare(a.paymentDate) ||
    NAME_ORDER.compare(a.studentName, b.studentName) ||
    a.id - b.id
  );
}

/** The report: the payments in order, and their totals. */
export function feesCollectionReport(
  records: readonly CollectedPaymentRecord[],
): { lines: CollectedPaymentLine[]; totals: CollectionTotals } {
  const lines = [...records]
    .sort(reportOrder)
    .map((record) => ({ ...record, payable: payableOf(record) }));
  const byMethod = new Map<PaymentMethodValue, MethodTotal>(
    PAYMENT_METHODS.map((method) => [method, { method, count: 0, total: 0 }]),
  );
  const totals = { amount: 0, fine: 0, total: 0 };
  for (const line of lines) {
    totals.amount += line.payable;
    totals.fine += line.fine;
    totals.total += line.totalPaid;
    const method = byMethod.get(line.method);
    if (method) {
      method.count += 1;
      method.total += line.totalPaid;
    }
  }
  return { lines, totals: { ...totals, byMethod: [...byMethod.values()] } };
}

/** The Reference No column: the transaction ID or cheque no; "—" for cash. */
export function referenceText(
  method: PaymentMethodValue,
  referenceNo: string | null,
): string {
  return method === "CASH" || !referenceNo ? "—" : referenceNo;
}

/** A row of the sheet, ready to show. */
export type CollectedPaymentRow = {
  id: number;
  /** "05 Dec 2026" */
  paymentDate: string;
  name: string;
  admissionNo: string;
  /** "One (B)" */
  classSection: string;
  feesType: string;
  /** "Cash", "Online Payment", "Cheque" */
  method: string;
  reference: string;
  /** "1,200.00" */
  amount: string;
  fine: string;
  total: string;
};

export function collectedPaymentRow(
  line: CollectedPaymentLine,
): CollectedPaymentRow {
  return {
    id: line.id,
    paymentDate: formatCalendarDate(fromIsoDate(line.paymentDate)),
    name: line.studentName,
    admissionNo: line.admissionNo,
    classSection: classSectionText(line.className, line.sectionName),
    feesType: line.feesType,
    method: PAYMENT_METHOD_LABEL[line.method],
    reference: referenceText(line.method, line.referenceNo),
    amount: formatMoney(line.payable),
    fine: formatMoney(line.fine),
    total: formatMoney(line.totalPaid),
  };
}

/** The meta line's Date: "01 Dec 2026 – 21 Dec 2026". */
export function dateRangeText(from: string, to: string): string {
  return `${formatCalendarDate(fromIsoDate(from))} – ${formatCalendarDate(fromIsoDate(to))}`;
}

/** "fees-collection-2026-12-01-to-2026-12-21.pdf" */
export function feesCollectionPdfName(from: string, to: string): string {
  return `fees-collection-${from}-to-${to}.pdf`;
}
