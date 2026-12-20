"use server";

// Fees Collect: admin only (PRD §2.2). Fees are session-scoped through
// their fees assign: every action works in the admin's working session.
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { Prisma } from "@/generated/prisma/client";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { studentDetailsPath } from "@/features/students/entities";
import { type ActionResult, fieldErrorsOf } from "@/lib/action-result";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import {
  formatCalendarDate,
  fromIsoDate,
  todayAtSchool,
  toIsoDate,
} from "@/lib/format";
import { centsOf, centsToText, formatMoney } from "@/lib/money";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages, type RecordNouns } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { FEES_PATH } from "../entities";
import { collectionLine, type CollectionLine } from "../student-fees/rules";
import { collectStudentChoices } from "./queries";
import { FEES_COLLECT_MESSAGES as M } from "./rules";
import {
  collectFeesSchema,
  collectPreviewSchema,
  type CollectionPreview,
} from "./schemas";

const NOUNS: RecordNouns = {
  singular: "payment",
  plural: "payments",
  title: "Payment",
};

const pairSchema = z.object({
  classId: recordIdSchema,
  sectionId: recordIdSchema,
});

/** Select Student: the class-section's students who have fees. */
export async function getCollectStudentChoices(
  input: unknown,
): Promise<ActionResult<{ students: { id: number; label: string }[] }>> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = pairSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.studentsLoadFailed };
  try {
    const students = await collectStudentChoices(
      session.id,
      parsed.data.classId,
      parsed.data.sectionId,
    );
    return { ok: true, data: { students } };
  } catch (error) {
    logActionError("load fees collect students", error);
    return { ok: false, error: M.studentsLoadFailed };
  }
}

// ------------------------------------------------------------ Payments

type Db = Prisma.TransactionClient;

/** A collect or revert refused inside its transaction: nothing written. */
class Refused extends Error {
  constructor(readonly result: ActionResult<never>) {
    super("refused");
  }
}

/** The ticked fees, as they would be paid on the date. */
type CollectionPlan = {
  fees: {
    id: number;
    amount: number;
    discount: number;
    tax: number;
    line: CollectionLine;
  }[];
  preview: CollectionPreview;
};

/**
 * The ticked fees of the student in the session, each unpaid with no
 * active payment, and what paying them on the date comes to (BR-F2,
 * BR-F3), by due date. Refused when one of them isn't this student's or
 * this session's (or is gone), or is paid already.
 */
async function collectionPlan(
  db: Db,
  studentId: number,
  sessionId: number,
  ids: readonly number[],
  paymentDate: string,
): Promise<CollectionPlan> {
  const rows = await db.studentFee.findMany({
    where: { id: { in: [...ids] } },
    select: {
      id: true,
      studentId: true,
      status: true,
      amount: true,
      discount: true,
      taxAmount: true,
      feesAssign: { select: { sessionId: true } },
      payments: { where: { revertedAt: null }, select: { id: true } },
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
  const theirs = rows.filter(
    (row) =>
      row.studentId === studentId && row.feesAssign.sessionId === sessionId,
  );
  if (theirs.length !== ids.length) {
    throw new Refused({ ok: false, error: M.feesGone, code: "NOT_FOUND" });
  }
  if (theirs.some((row) => row.status !== "UNPAID" || row.payments.length)) {
    throw new Refused({ ok: false, error: M.alreadyPaid, code: "NOT_FOUND" });
  }
  const fees = theirs
    .map((row) => {
      const fee = {
        id: row.id,
        amount: centsOf(row.amount),
        discount: centsOf(row.discount),
        tax: centsOf(row.taxAmount),
      };
      const dueDate = toIsoDate(row.feesMaster.dueDate);
      const line = collectionLine(
        fee,
        {
          dueDate,
          fineType: row.feesMaster.fineType,
          finePercent: centsOf(row.feesMaster.finePercentage),
          fineAmount: centsOf(row.feesMaster.fineAmount),
        },
        paymentDate,
      );
      return {
        ...fee,
        line,
        dueDate,
        group: row.feesMaster.feesGroup.name,
        type: row.feesMaster.feesType.name,
      };
    })
    .sort((a, b) =>
      a.dueDate === b.dueDate ? a.id - b.id : a.dueDate < b.dueDate ? -1 : 1,
    );
  const totalCents = fees.reduce((sum, fee) => sum + fee.line.total, 0);
  return {
    fees,
    preview: {
      lines: fees.map((fee) => ({
        id: fee.id,
        group: fee.group,
        type: fee.type,
        dueDate: formatCalendarDate(fromIsoDate(fee.dueDate)),
        amount: formatMoney(fee.amount),
        discount: formatMoney(fee.discount),
        tax: formatMoney(fee.tax),
        fine: formatMoney(fee.line.fine),
        total: formatMoney(fee.line.total),
      })),
      totalCents,
      total: formatMoney(totalCents),
    },
  };
}

function revalidateFees(studentId: number): void {
  revalidatePath(FEES_PATH.collect, "layout");
  revalidatePath(studentDetailsPath("admin", studentId));
  revalidatePath(studentDetailsPath("teacher", studentId));
  revalidatePath(FEES_PATH.studentFees);
  // A fees master or assign with payments is locked.
  revalidatePath(FEES_PATH.assign, "layout");
  revalidatePath(FEES_PATH.masters, "layout");
}

/** The modal's lines and Total Payable for the ticked fees on a date. */
export async function previewFeesCollection(
  input: unknown,
): Promise<ActionResult<CollectionPreview>> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = collectPreviewSchema(todayAtSchool()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    return {
      ok: false,
      error: fieldErrors.paymentDate ?? M.loadFailed,
      fieldErrors,
    };
  }
  const { studentId, studentFeeIds, paymentDate } = parsed.data;
  try {
    const plan = await collectionPlan(
      prisma,
      studentId,
      session.id,
      studentFeeIds,
      paymentDate,
    );
    return { ok: true, data: plan.preview };
  } catch (error) {
    if (error instanceof Refused) return error.result;
    logActionError("preview fees collection", error);
    return { ok: false, error: M.loadFailed };
  }
}

/**
 * Pay the ticked fees in full (OQ-12): one fee_payment per fee with its
 * figures and the fine of the payment date (BR-F2), and the fee PAID with
 * paid_amount = its total paid (BR-F4). The fees' rows are locked first,
 * in id order, so a second Pay of the same fees (a double click, another
 * admin) waits and then finds them paid. Nothing is saved when the total
 * differs from the one the admin saw.
 */
export async function collectFees(
  input: unknown,
): Promise<ActionResult<{ totalCents: number; count: number }>> {
  const { user } = await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = collectFeesSchema(todayAtSchool()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    return {
      ok: false,
      error: fieldErrors.studentFeeIds ?? recordMessages(NOUNS).checkFields,
      fieldErrors,
    };
  }
  const values = parsed.data;
  const ids = [...values.studentFeeIds].sort((a, b) => a - b);
  try {
    const saved = await prisma.$transaction(async (tx) => {
      // Locks first: the first plain read fixes what this transaction sees.
      await tx.$queryRaw`SELECT id FROM student_fee WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const plan = await collectionPlan(
        tx,
        values.studentId,
        session.id,
        ids,
        values.paymentDate,
      );
      if (plan.preview.totalCents !== values.expectedTotalCents) {
        throw new Refused({
          ok: false,
          error: M.totalChanged(plan.preview.totalCents),
          code: "STALE",
        });
      }
      const paymentDate = fromIsoDate(values.paymentDate);
      for (const fee of plan.fees) {
        const totalPaid = centsToText(fee.line.total);
        await tx.feePayment.create({
          data: {
            studentFeeId: fee.id,
            studentId: values.studentId,
            amount: centsToText(fee.amount),
            discount: centsToText(fee.discount),
            tax: centsToText(fee.tax),
            fine: centsToText(fee.line.fine),
            totalPaid,
            paymentMethod: values.method,
            referenceNo: values.referenceNo,
            paymentDate,
            collectedById: user.id,
          },
        });
        await tx.studentFee.update({
          where: { id: fee.id },
          data: { status: "PAID", paidAmount: totalPaid },
        });
      }
      return { totalCents: plan.preview.totalCents, count: plan.fees.length };
    });
    revalidateFees(values.studentId);
    return { ok: true, data: saved };
  } catch (error) {
    if (error instanceof Refused) {
      if (!error.result.ok && error.result.code === "NOT_FOUND")
        revalidateFees(values.studentId);
      return error.result;
    }
    logActionError("collect fees", error);
    return { ok: false, error: M.collectFailed };
  }
}

/**
 * Revert a payment: it is marked (reverted_at, reverted_by), never deleted,
 * and its fee is UNPAID again with nothing paid, so it can be paid again
 * (a new payment). The payment's row is locked first, then its fee's.
 */
export async function revertFeePayment(
  paymentId: unknown,
): Promise<ActionResult> {
  const { user } = await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = recordIdSchema.safeParse(paymentId);
  if (!parsed.success) {
    return { ok: false, error: M.revertGone, code: "NOT_FOUND" };
  }
  const id = parsed.data;
  try {
    const studentId = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ studentFeeId: number }[]>`
        SELECT student_fee_id AS studentFeeId FROM fee_payment WHERE id = ${id} FOR UPDATE`;
      const feeId = locked[0]?.studentFeeId;
      if (feeId === undefined) {
        throw new Refused({
          ok: false,
          error: M.revertGone,
          code: "NOT_FOUND",
        });
      }
      await tx.$queryRaw`SELECT id FROM student_fee WHERE id = ${feeId} FOR UPDATE`;
      const payment = await tx.feePayment.findUniqueOrThrow({
        where: { id },
        select: {
          revertedAt: true,
          studentFee: {
            select: {
              studentId: true,
              feesAssign: { select: { sessionId: true } },
            },
          },
        },
      });
      if (payment.revertedAt !== null) {
        throw new Refused({
          ok: false,
          error: M.revertGone,
          code: "NOT_FOUND",
        });
      }
      if (payment.studentFee.feesAssign.sessionId !== session.id) {
        throw new Refused({
          ok: false,
          error: M.revertNotHere,
          code: "NOT_FOUND",
        });
      }
      await tx.feePayment.update({
        where: { id },
        data: { revertedAt: new Date(), revertedById: user.id },
      });
      await tx.studentFee.update({
        where: { id: feeId },
        data: { status: "UNPAID", paidAmount: 0 },
      });
      return payment.studentFee.studentId;
    });
    revalidateFees(studentId);
    return { ok: true };
  } catch (error) {
    if (error instanceof Refused) return error.result;
    logActionError("revert fee payment", error);
    return { ok: false, error: M.revertFailed };
  }
}
