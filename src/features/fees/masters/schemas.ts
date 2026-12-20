// A-46 Fees Master add / edit: one schema for the form and the server
// action. Every field also accepts its own output, so the action checks
// the parsed values again. Amounts leave as Prisma's decimal text
// ("120.00"); the fine fields leave as the fine type decides (BR-F1): a
// percentage fine's amount is worked out here from the amount, whatever
// was sent, and a value the fine type doesn't use becomes "0.00".
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { centsToText } from "@/lib/money";
import { type RecordStatusValue, statusSchema } from "@/lib/record";
import {
  FEES_MASTER_MESSAGES as M,
  type FieldRead,
  fineValues,
  FINE_TYPES,
  type FineTypeValue,
  readAmount,
  readFineAmount,
  readPercent,
} from "./rules";

/** Typed text, trimmed; nothing sent is "". */
const text = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) =>
    value === null || value === undefined ? "" : String(value).trim(),
  );

/** A required "YYYY-MM-DD" date. */
const dueDateSchema = text.transform((value, ctx) => {
  if (value === "") {
    ctx.addIssue({ code: "custom", message: M.dueRequired });
    return z.NEVER;
  }
  if (!isCalendarDate(value)) {
    ctx.addIssue({ code: "custom", message: M.dateInvalid });
    return z.NEVER;
  }
  return value;
});

/** Amount ($) as Prisma's decimal text: "120.5" → "120.50". */
const amountSchema = text.transform((value, ctx) => {
  const read = readAmount(value);
  if (!read.ok) {
    ctx.addIssue({ code: "custom", message: read.message });
    return z.NEVER;
  }
  return centsToText(read.value);
});

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * The field the fine type needs: Percentage for a percentage fine, Fine
 * Amount for a fixed one. It runs even when another field failed, so one
 * submit shows every problem.
 */
function checkFine(
  values: {
    fineType?: unknown;
    finePercentage?: unknown;
    fineAmount?: unknown;
  },
  ctx: z.RefinementCtx,
): void {
  const problem = (field: string, read: FieldRead) => {
    if (!read.ok) {
      ctx.addIssue({ code: "custom", path: [field], message: read.message });
    }
  };
  if (values.fineType === "PERCENTAGE") {
    problem("finePercentage", readPercent(textOf(values.finePercentage)));
  }
  if (values.fineType === "FIXED") {
    problem("fineAmount", readFineAmount(textOf(values.fineAmount)));
  }
}

/** A value the checks above already accepted. */
function valueOf(read: FieldRead): number {
  if (!read.ok) throw new Error(read.message);
  return read.value;
}

export const feesMasterSchema = z
  .object({
    feesGroupId: selectedId(M.selectGroup),
    feesTypeId: selectedId(M.selectType),
    dueDate: dueDateSchema,
    amount: amountSchema,
    fineType: z.enum(FINE_TYPES, { error: M.selectFineType }),
    finePercentage: text,
    fineAmount: text,
    status: statusSchema,
  })
  .superRefine(checkFine, { when: () => true })
  .transform((values) => {
    const fine = fineValues(
      values.fineType,
      valueOf(readAmount(values.amount)),
      values.fineType === "PERCENTAGE"
        ? valueOf(readPercent(values.finePercentage))
        : null,
      values.fineType === "FIXED"
        ? valueOf(readFineAmount(values.fineAmount))
        : null,
    );
    return {
      ...values,
      finePercentage: centsToText(fine.percent),
      fineAmount: centsToText(fine.fineCents),
    };
  });

export type FeesMasterInput = z.input<typeof feesMasterSchema>;
export type FeesMasterValues = z.output<typeof feesMasterSchema>;

/** The form's fields, in the order a server message should focus them. */
export const FEES_MASTER_FIELDS = [
  "feesGroupId",
  "feesTypeId",
  "dueDate",
  "amount",
  "fineType",
  "finePercentage",
  "fineAmount",
  "status",
] as const;

/** A-45 one row of the list, ready to show. */
export type FeesMasterRow = {
  id: number;
  group: string;
  type: string;
  /** "14 Jan 2027" */
  dueDate: string;
  /** "1,200.00" */
  amount: string;
  /** "None", "Percentage" or "Fixed" */
  fineType: string;
  /** "0", "10", "2.5" */
  percentage: string;
  /** "12.00" */
  fineAmount: string;
  status: RecordStatusValue;
};

/** A-46 the edit page's saved values, as the form's fields hold them. */
export type FeesMasterForEdit = {
  id: number;
  feesGroupId: number;
  feesTypeId: number;
  /** "2027-01-14" */
  dueDate: string;
  /** "120.00" */
  amount: string;
  fineType: FineTypeValue;
  /** A percentage fine's "10" or "2.5"; "" for any other fine type. */
  finePercentage: string;
  /** A fixed fine's "5.00"; "" for any other fine type. */
  fineAmount: string;
  status: RecordStatusValue;
  /** Students have fees of it: its group, type and amount are fixed. */
  assigned: boolean;
};

/** A choice of the Fees Group or Fees Type select. */
export type FeesMasterChoice = { id: number; label: string };

export type FeesMasterFormOptions = {
  groups: FeesMasterChoice[];
  types: FeesMasterChoice[];
};
