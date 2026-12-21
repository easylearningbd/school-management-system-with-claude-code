// Reads for A-60 Due Fees (admin; PRD §4.3 Reports ▸ Report; BR-F5). The
// page checks the role first. Session-scoped: a fee belongs to the session
// of its fees assign, and the class and section are the assign's (the
// class when the fee was assigned), never the student's enrollment now.
// One query reads the fees with what the rows need; the rules decide and
// add up in whole cents.
import "server-only";
import { fullName } from "@/features/students/students/rules";
import { prisma } from "@/lib/db";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import { centsOf, formatMoney } from "@/lib/money";
import type { DueFeesSearch } from "./schemas";
import {
  type DueFeeRecord,
  type DueFeeRow,
  dueFeeRow,
  dueFeesReport,
} from "./rules";

/** The sheet's rows and summary, ready to show. */
export type DueFeesView = {
  rows: DueFeeRow[];
  /** "1,240.00" */
  totals: { amount: string; fine: string; due: string };
  /** The same in whole cents (tests, the Student Details check). */
  cents: { amount: number; fine: number; due: number };
};

/** Select Fees Type: the fees types with a fees master in the session. */
export async function dueFeesTypeChoices(
  sessionId: number,
): Promise<{ id: number; label: string }[]> {
  const types = await prisma.feesType.findMany({
    where: { masters: { some: { sessionId } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
  return types.map((type) => ({ id: type.id, label: type.name }));
}

/**
 * The session's unpaid fees due before `today` that match the filters: by
 * class, section, student and due date, each with its Payable and today's
 * fine, and their totals.
 */
export async function getDueFeesReport(
  sessionId: number,
  search: DueFeesSearch,
  today: string,
): Promise<DueFeesView> {
  const fees = await prisma.studentFee.findMany({
    where: {
      status: { not: "PAID" },
      feesAssign: {
        sessionId,
        ...(search.classId === null ? {} : { classId: search.classId }),
        ...(search.sectionId === null ? {} : { sectionId: search.sectionId }),
      },
      feesMaster: {
        dueDate: { lt: fromIsoDate(today) },
        ...(search.typeId === null ? {} : { feesTypeId: search.typeId }),
      },
    },
    select: {
      id: true,
      amount: true,
      discount: true,
      taxAmount: true,
      paidAmount: true,
      status: true,
      student: {
        select: { firstName: true, lastName: true, admissionNo: true },
      },
      feesAssign: {
        select: {
          classId: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
      feesMaster: {
        select: {
          dueDate: true,
          fineType: true,
          finePercentage: true,
          fineAmount: true,
          feesType: { select: { name: true } },
        },
      },
    },
  });
  const records = fees.map((fee): DueFeeRecord => ({
    id: fee.id,
    studentName: fullName(fee.student),
    admissionNo: fee.student.admissionNo,
    classId: fee.feesAssign.classId,
    className: fee.feesAssign.class.name,
    sectionName: fee.feesAssign.section.name,
    feesType: fee.feesMaster.feesType.name,
    amount: centsOf(fee.amount),
    discount: centsOf(fee.discount),
    tax: centsOf(fee.taxAmount),
    paid: centsOf(fee.paidAmount),
    status: fee.status,
    dueDate: toIsoDate(fee.feesMaster.dueDate),
    fineType: fee.feesMaster.fineType,
    // Hundredths of a percent, as percentFine takes them.
    finePercent: centsOf(fee.feesMaster.finePercentage),
    fineAmount: centsOf(fee.feesMaster.fineAmount),
  }));
  const { lines, totals } = dueFeesReport(records, today);
  return {
    rows: lines.map(dueFeeRow),
    totals: {
      amount: formatMoney(totals.amount),
      fine: formatMoney(totals.fine),
      due: formatMoney(totals.due),
    },
    cents: totals,
  };
}
