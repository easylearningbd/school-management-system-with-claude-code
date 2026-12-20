// The payment form of Fees Collect (Fees Collect Pay 2.png), shared by the
// modal (react-hook-form) and the server actions: the browser checks first,
// the server again. `today` is todayAtSchool() where it runs.
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import { recordIdSchema } from "@/lib/record";
import { PAYMENT_METHODS } from "../student-fees/rules";
import { FEES_COLLECT_MESSAGES as M, REFERENCE_MAX } from "./rules";

/** Payment Date: required, a real date, not after today (school time). */
function paymentDate(today: string) {
  return z.string().transform((value, ctx) => {
    const date = value.trim();
    if (date === "") {
      ctx.addIssue({ code: "custom", message: M.paymentDateRequired });
      return z.NEVER;
    }
    if (!isCalendarDate(date)) {
      ctx.addIssue({ code: "custom", message: M.paymentDateInvalid });
      return z.NEVER;
    }
    if (date > today) {
      ctx.addIssue({ code: "custom", message: M.paymentDateFuture });
      return z.NEVER;
    }
    return date;
  });
}

const feeIds = z
  .array(recordIdSchema, { error: M.selectFees })
  .min(1, M.selectFees)
  .max(500)
  .transform((ids) => [...new Set(ids)]);

/** What the modal's fields hold (Reference No may be left out for cash). */
export type PaymentFormValues = z.input<ReturnType<typeof paymentFormSchema>>;

/**
 * Payment Date, Payment Method and Reference No: required for Online
 * ("Transaction ID") and Cheque ("Cheque No"), trimmed, at most 50
 * characters; never kept for cash.
 */
export function paymentFormSchema(today: string) {
  return z
    .object({
      paymentDate: paymentDate(today),
      method: z.enum(PAYMENT_METHODS, { error: M.selectMethod }),
      referenceNo: z.string().default(""),
    })
    .transform((values, ctx) => {
      if (values.method === "CASH") return { ...values, referenceNo: null };
      const referenceNo = values.referenceNo.trim();
      if (referenceNo === "") {
        ctx.addIssue({
          code: "custom",
          path: ["referenceNo"],
          message: M.referenceRequired[values.method],
        });
        return z.NEVER;
      }
      if (referenceNo.length > REFERENCE_MAX) {
        ctx.addIssue({
          code: "custom",
          path: ["referenceNo"],
          message: M.referenceTooLong,
        });
        return z.NEVER;
      }
      return { ...values, referenceNo };
    });
}

/** The checked form: no reference for cash. */
export type PaymentFormOutput = z.output<ReturnType<typeof paymentFormSchema>>;

/** previewFeesCollection: the ticked fees on a payment date. */
export function collectPreviewSchema(today: string) {
  return z.object({
    studentId: recordIdSchema,
    studentFeeIds: feeIds,
    paymentDate: paymentDate(today),
  });
}

/** collectFees: the form, the ticked fees and the total the admin saw. */
export function collectFeesSchema(today: string) {
  return z
    .object({
      studentId: recordIdSchema,
      studentFeeIds: feeIds,
      expectedTotalCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    })
    .and(paymentFormSchema(today));
}

export type CollectFeesInput = z.output<ReturnType<typeof collectFeesSchema>>;

/** One line of the modal: a fee as it would be paid on the date. */
export type CollectionPreviewLine = {
  id: number;
  group: string;
  type: string;
  /** "10 Jan 2026" */
  dueDate: string;
  /** "120.00" */
  amount: string;
  discount: string;
  tax: string;
  fine: string;
  total: string;
};

/** The modal's table and its Total Payable (whole cents, sent back on Pay). */
export type CollectionPreview = {
  lines: CollectionPreviewLine[];
  totalCents: number;
  /** "146.13" */
  total: string;
};
