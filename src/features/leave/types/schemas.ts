// A-40 Add / Edit Leave Type form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones. There
// is no Role field: every type is saved for students (OQ-22).
import * as z from "zod";
import { nameSchema } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import { LEAVE_TYPE_DESCRIPTION_MAX, LEAVE_TYPE_MESSAGES } from "./rules";

const M = LEAVE_TYPE_MESSAGES;

export const leaveTypeSchema = z.object({
  // BR-G1: trimmed, inner spaces collapsed, 1-100 characters.
  name: nameSchema,
  status: statusSchema,
  // Optional: trimmed, and "" is no description (NULL).
  description: z
    .string()
    // A paste far over the limit is cut before it is checked.
    .max(LEAVE_TYPE_DESCRIPTION_MAX * 4, M.descriptionTooLong)
    .nullish()
    .transform((value, ctx) => {
      const text = (value ?? "").trim();
      if (text.length > LEAVE_TYPE_DESCRIPTION_MAX) {
        ctx.addIssue({ code: "custom", message: M.descriptionTooLong });
        return z.NEVER;
      }
      return text === "" ? null : text;
    }),
});

export type LeaveTypeInput = z.input<typeof leaveTypeSchema>;
export type LeaveTypeValues = z.output<typeof leaveTypeSchema>;

/** A row of the Leave Type table (Leave Type 2.png). */
export type LeaveTypeRow = {
  id: number;
  name: string;
  description: string | null;
  role: "STUDENT" | "TEACHER";
  status: RecordStatusValue;
};
