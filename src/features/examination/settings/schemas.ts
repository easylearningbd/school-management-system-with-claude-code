// A-25 Examination Settings form. The same schema runs in the form and
// again in the server action; the saved value is the parsed one ("40.00"
// is saved as "40").
import * as z from "zod";
import type { RecordNouns } from "@/lib/record";
import { normalizePassMark } from "./rules";

/** recordMessages() words: "Examination settings updated successfully". */
export const EXAM_SETTINGS_NOUNS: RecordNouns = {
  singular: "examination settings",
  plural: "examination settings",
  title: "Examination Settings",
};

export const EXAM_SETTINGS_MESSAGES = {
  passMarkRequired: "Pass mark is required",
  passMarkRange: "Pass mark must be a number from 0 to 100",
} as const;

const M = EXAM_SETTINGS_MESSAGES;

export const examSettingsSchema = z.object({
  // A percentage 0-100 with at most two decimals, kept as text: never a float.
  passMark: z
    .string({ error: M.passMarkRequired })
    .trim()
    .min(1, M.passMarkRequired)
    .transform((value, ctx) => {
      const passMark = normalizePassMark(value);
      if (passMark === null) {
        ctx.addIssue({ code: "custom", message: M.passMarkRange });
        return z.NEVER;
      }
      return passMark;
    }),
});

export type ExamSettingsInput = z.input<typeof examSettingsSchema>;
export type ExamSettingsValues = z.output<typeof examSettingsSchema>;
