// A-60 Due Fees (PRD §4.3 Reports ▸ Report; BR-F2, BR-F3, BR-F5): the
// working session's student fees that are not paid and whose due date is
// before today (school time), each with its Payable and today's fine (the
// same as Student Details ▸ Fees shows for it), and their totals. Pure and
// in whole cents: the page reads the fees, this decides and adds up.
import { classSectionText } from "@/features/attendance/rules";
import {
  type FeeAmounts,
  type FineTerms,
  fineOf,
  isOverdue,
  payableOf,
} from "@/features/fees/student-fees/rules";
import { formatMoney } from "@/lib/money";
import { NAME_ORDER } from "../rules";

/** A student fee as read for the report, in whole cents and ISO dates. */
export type DueFeeRecord = FeeAmounts &
  FineTerms & {
    id: number;
    studentName: string;
    admissionNo: string;
    /** The fees assign's class (the Class dropdown sorts by its id). */
    classId: number;
    className: string;
    sectionName: string;
    feesType: string;
  };

/** A due fee with what it comes to today. */
export type DueFeeLine = DueFeeRecord & { payable: number; fine: number };

/** The summary, in whole cents: Grand Total Due = Amount + Fine. */
export type DueFeesTotals = { amount: number; fine: number; due: number };

/**
 * BR-F5: a fee is due when it isn't PAID (PARTIAL is unused, OQ-12) and its
 * due date is before today: the day after the due date, as its fine starts
 * (BR-F2). A fee due today is not due yet.
 */
export function isDueFee(
  fee: Pick<DueFeeRecord, "status" | "dueDate">,
  today: string,
): boolean {
  return fee.status !== "PAID" && isOverdue(fee.dueDate, today);
}

/** Class (the dropdown's order), section, student, due date, type, id. */
function reportOrder(a: DueFeeRecord, b: DueFeeRecord): number {
  return (
    a.classId - b.classId ||
    NAME_ORDER.compare(a.sectionName, b.sectionName) ||
    NAME_ORDER.compare(a.studentName, b.studentName) ||
    a.dueDate.localeCompare(b.dueDate) ||
    NAME_ORDER.compare(a.feesType, b.feesType) ||
    a.id - b.id
  );
}

/**
 * The report: the due fees among `records`, in order, each with its
 * Payable (Amount − Discount + Tax) and today's fine (fineOf), and the
 * totals of them all.
 */
export function dueFeesReport(
  records: readonly DueFeeRecord[],
  today: string,
): { lines: DueFeeLine[]; totals: DueFeesTotals } {
  const lines = records
    .filter((record) => isDueFee(record, today))
    .sort(reportOrder)
    .map((record) => ({
      ...record,
      payable: payableOf(record),
      fine: fineOf(record, record, today),
    }));
  const totals: DueFeesTotals = { amount: 0, fine: 0, due: 0 };
  for (const line of lines) {
    totals.amount += line.payable;
    totals.fine += line.fine;
  }
  totals.due = totals.amount + totals.fine;
  return { lines, totals };
}

/** A row of the sheet, ready to show. */
export type DueFeeRow = {
  id: number;
  name: string;
  admissionNo: string;
  /** "One (B)" */
  classSection: string;
  feesType: string;
  /** The Payable: "120.00" */
  amount: string;
  /** Today's fine, "5.00", for the red "+ 5.00"; null without one. */
  fine: string | null;
};

export function dueFeeRow(line: DueFeeLine): DueFeeRow {
  return {
    id: line.id,
    name: line.studentName,
    admissionNo: line.admissionNo,
    classSection: classSectionText(line.className, line.sectionName),
    feesType: line.feesType,
    amount: formatMoney(line.payable),
    fine: line.fine > 0 ? formatMoney(line.fine) : null,
  };
}

/** "due-fees-2026-12-21.pdf": the day it was made. */
export function dueFeesPdfName(today: string): string {
  return `due-fees-${today}.pdf`;
}
