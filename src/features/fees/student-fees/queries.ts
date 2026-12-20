// A student's fees in a session (PRD §6 student_fee; BR-F2–BR-F4): Student
// Details ▸ Fees and its top "Due Fees" card (A-55, T-18, the working
// session) and the student's own Fees page (S-04, the current session). A
// fee belongs to the session of its fees assign. An unpaid fee's fine is
// worked out for today in school time; a paid fee shows its active
// payment's saved figures (BR-F2). The details page has already checked
// the role, the student and the teacher scope; S-04 finds the student from
// the signed-in login only.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  formatCalendarDate,
  fromIsoDate,
  todayAtSchool,
  toIsoDate,
} from "@/lib/format";
import { centsOf, formatMoney } from "@/lib/money";
import { type ListPage, pageCount, type PageRequest } from "@/lib/pagination";
import { FINE_TYPE_LABEL, formatPercent } from "../masters/rules";
import {
  type FeePaymentRecord,
  type FeeTotals,
  type StudentFeeLine,
  type StudentFeeRecord,
  type StudentFeeStatusValue,
  paymentDetails,
  paymentReference,
  studentFeeLines,
} from "./rules";

/** A fee's active payment: at most one, as a fee is paid in full once. */
const ACTIVE_PAYMENT = {
  where: { revertedAt: null },
  orderBy: { id: "desc" },
  take: 1,
  select: {
    id: true,
    amount: true,
    discount: true,
    tax: true,
    fine: true,
    totalPaid: true,
    paymentMethod: true,
    referenceNo: true,
    paymentDate: true,
  },
} as const satisfies Prisma.StudentFee$paymentsArgs;

type PaymentRow = Prisma.FeePaymentGetPayload<{
  select: (typeof ACTIVE_PAYMENT)["select"];
}>;

export function paymentOf(row: PaymentRow): FeePaymentRecord {
  return {
    id: row.id,
    amount: centsOf(row.amount),
    discount: centsOf(row.discount),
    tax: centsOf(row.tax),
    fine: centsOf(row.fine),
    totalPaid: centsOf(row.totalPaid),
    method: row.paymentMethod,
    referenceNo: row.referenceNo,
    paymentDate: toIsoDate(row.paymentDate),
  };
}

/** One line of the Fees table, ready to show. */
export type StudentFeeRow = {
  id: number;
  group: string;
  type: string;
  /** "10 Jan 2026" */
  dueDate: string;
  /** "1,200.00" */
  amount: string;
  discount: string;
  tax: string;
  payable: string;
  status: StudentFeeStatusValue;
  /** "Fixed" */
  fineType: string;
  /** "2.5", as the Fees Master list shows it. */
  percentage: string;
  /**
   * Unpaid: today's fine ("1.13", or "0.00" up to the due date). Paid: the
   * fine its payment saved.
   */
  fine: string;
  /** A fine above 0: S-04 shows it in red. */
  hasFine: boolean;
  /**
   * The active payment, as S-04's Details shows it: "Online Payment
   * #XT4OXRD7…", and the whole reference for its hover; null while unpaid.
   */
  payment: { details: string; reference: string } | null;
};

/** The Fees Overview totals (whole cents) and one page of the table. */
export type StudentFeesView = {
  totals: FeeTotals;
  page: ListPage<StudentFeeRow>;
};

/**
 * The student's fees of the session, with their fees masters' terms and
 * their active payments.
 */
export async function feeRecords(
  studentId: number,
  sessionId: number,
): Promise<StudentFeeRecord[]> {
  const fees = await prisma.studentFee.findMany({
    where: { studentId, feesAssign: { sessionId } },
    select: {
      payments: ACTIVE_PAYMENT,
      id: true,
      amount: true,
      discount: true,
      taxAmount: true,
      paidAmount: true,
      status: true,
      feesMaster: {
        select: {
          dueDate: true,
          fineType: true,
          finePercentage: true,
          fineAmount: true,
          feesGroup: { select: { name: true } },
          feesType: { select: { name: true } },
        },
      },
    },
  });
  return fees.map((fee) => ({
    id: fee.id,
    group: fee.feesMaster.feesGroup.name,
    type: fee.feesMaster.feesType.name,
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
    payment: fee.payments[0] ? paymentOf(fee.payments[0]) : null,
  }));
}

/** A line of the Fees table as shown (Student Details, S-04, Fees Collect). */
export function studentFeeRow(line: StudentFeeLine): StudentFeeRow {
  return {
    id: line.id,
    group: line.group,
    type: line.type,
    dueDate: formatCalendarDate(fromIsoDate(line.dueDate)),
    amount: formatMoney(line.amount),
    discount: formatMoney(line.discount),
    tax: formatMoney(line.tax),
    payable: formatMoney(line.payable),
    status: line.status,
    fineType: FINE_TYPE_LABEL[line.fineType],
    percentage: formatPercent(line.finePercent),
    fine: formatMoney(line.fine),
    hasFine: line.fine > 0,
    payment: line.payment
      ? {
          details: paymentDetails(line.payment),
          reference: paymentReference(line.payment),
        }
      : null,
  };
}

/**
 * The student's fees in the session: the totals of them all, and one page
 * of them by due date. A page past the end shows the last one.
 */
export async function studentFees(
  studentId: number,
  sessionId: number | null,
  request: PageRequest,
  today: string = todayAtSchool(),
): Promise<StudentFeesView> {
  const records =
    sessionId === null ? [] : await feeRecords(studentId, sessionId);
  const { lines, totals } = studentFeeLines(records, today);
  const pages = pageCount(lines.length, request.perPage);
  const page = Math.min(request.page, pages);
  const start = (page - 1) * request.perPage;
  return {
    totals,
    page: {
      rows: lines.slice(start, start + request.perPage).map(studentFeeRow),
      total: lines.length,
      page,
      perPage: request.perPage,
      pageCount: pages,
    },
  };
}

/** The top "Due Fees" card: what the student owes today, in whole cents. */
export async function studentDueFees(
  studentId: number,
  sessionId: number | null,
  today: string = todayAtSchool(),
): Promise<number> {
  if (sessionId === null) return 0;
  const records = await feeRecords(studentId, sessionId);
  return studentFeeLines(records, today).totals.due;
}

/**
 * S-04: the fees of the student whose login is `userId`, in the session;
 * null when they have no enrollment in it. Nothing else names the student.
 */
export async function myStudentFees(
  userId: string,
  sessionId: number,
  request: PageRequest,
  today: string = todayAtSchool(),
): Promise<StudentFeesView | null> {
  const enrollment = await prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: { studentId: true },
  });
  if (!enrollment) return null;
  return studentFees(enrollment.studentId, sessionId, request, today);
}
