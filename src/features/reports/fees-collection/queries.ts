// Reads for A-61 Fees Collection (admin; PRD §4.3 Reports ▸ Report). The
// page checks the role first. The active (not reverted) payments made
// from `from` to `to`, both days included, from any session; the class
// and section are those of the fee's fees assign (the class when the fee
// was assigned), never the student's enrollment now. One query reads the
// payments with what the rows need; the rules order and add up in whole
// cents, from the figures saved on each payment.
import "server-only";
import { PAYMENT_METHOD_LABEL } from "@/features/fees/student-fees/rules";
import { fullName } from "@/features/students/students/rules";
import { prisma } from "@/lib/db";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import { centsOf, formatMoney } from "@/lib/money";
import {
  type CollectedPaymentRecord,
  type CollectedPaymentRow,
  collectedPaymentRow,
  type CollectionTotals,
  feesCollectionReport,
} from "./rules";
import type { CollectionSearch } from "./schemas";

/** The sheet's rows and summary, ready to show. */
export type FeesCollectionView = {
  rows: CollectedPaymentRow[];
  /** "1,240.00" */
  totals: { amount: string; fine: string; total: string };
  /** "By payment method": Cash, Online Payment, Cheque, 0 / "0.00" for none. */
  byMethod: { method: string; count: number; total: string }[];
  /** The same in whole cents (tests). */
  cents: CollectionTotals;
};

/** The payments of the report, newest first, with their totals. */
export async function getFeesCollectionReport(
  search: CollectionSearch,
): Promise<FeesCollectionView> {
  const payments = await prisma.feePayment.findMany({
    where: {
      revertedAt: null,
      paymentDate: {
        gte: fromIsoDate(search.from),
        lte: fromIsoDate(search.to),
      },
      ...(search.classId === null
        ? {}
        : {
            studentFee: {
              feesAssign: {
                classId: search.classId,
                ...(search.sectionId === null
                  ? {}
                  : { sectionId: search.sectionId }),
              },
            },
          }),
    },
    select: {
      id: true,
      paymentDate: true,
      paymentMethod: true,
      referenceNo: true,
      amount: true,
      discount: true,
      tax: true,
      fine: true,
      totalPaid: true,
      student: {
        select: { firstName: true, lastName: true, admissionNo: true },
      },
      studentFee: {
        select: {
          feesAssign: {
            select: {
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
          feesMaster: { select: { feesType: { select: { name: true } } } },
        },
      },
    },
  });
  const records = payments.map((payment): CollectedPaymentRecord => ({
    id: payment.id,
    paymentDate: toIsoDate(payment.paymentDate),
    studentName: fullName(payment.student),
    admissionNo: payment.student.admissionNo,
    className: payment.studentFee.feesAssign.class.name,
    sectionName: payment.studentFee.feesAssign.section.name,
    feesType: payment.studentFee.feesMaster.feesType.name,
    method: payment.paymentMethod,
    referenceNo: payment.referenceNo,
    amount: centsOf(payment.amount),
    discount: centsOf(payment.discount),
    tax: centsOf(payment.tax),
    fine: centsOf(payment.fine),
    totalPaid: centsOf(payment.totalPaid),
  }));
  const { lines, totals } = feesCollectionReport(records);
  return {
    rows: lines.map(collectedPaymentRow),
    totals: {
      amount: formatMoney(totals.amount),
      fine: formatMoney(totals.fine),
      total: formatMoney(totals.total),
    },
    byMethod: totals.byMethod.map((line) => ({
      method: PAYMENT_METHOD_LABEL[line.method],
      count: line.count,
      total: formatMoney(line.total),
    })),
    cents: totals,
  };
}
