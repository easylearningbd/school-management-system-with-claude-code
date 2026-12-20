// A-44 Add / Edit Fees Type form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones.
import * as z from "zod";
import { nameSchema } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import { feesDescriptionSchema } from "../schemas";
import {
  checkFeesTypeCode,
  FEES_TYPE_CODE_MAX,
  FEES_TYPE_MESSAGES,
} from "./rules";

/** Optional: trimmed, upper case, letters, numbers and "-"; "" is NULL. */
const codeSchema = z
  .string()
  // A paste far over the limit is cut before it is checked.
  .max(FEES_TYPE_CODE_MAX * 4, FEES_TYPE_MESSAGES.codeTooLong)
  .nullish()
  .transform((value, ctx) => {
    const checked = checkFeesTypeCode(value ?? "");
    if (!checked.ok) {
      ctx.addIssue({ code: "custom", message: checked.message });
      return z.NEVER;
    }
    return checked.code;
  });

export const feesTypeSchema = z.object({
  // BR-G1: trimmed, inner spaces collapsed, 1-100 characters.
  name: nameSchema,
  code: codeSchema,
  description: feesDescriptionSchema,
  status: statusSchema,
});

export type FeesTypeInput = z.input<typeof feesTypeSchema>;
export type FeesTypeValues = z.output<typeof feesTypeSchema>;

/** A row of the Fees Type table (Fees Type 2.png). */
export type FeesTypeRow = {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  status: RecordStatusValue;
};
