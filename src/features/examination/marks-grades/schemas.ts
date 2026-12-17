// A-20 Marks Grade add / edit form. The same schema runs in the form and
// again in the server action; the saved values are the parsed ones. The form
// sends the parsed values, so every field also accepts its own output (a
// percent as a number, remarks as null).
import * as z from "zod";
import { normalizeName } from "@/lib/name-status";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import {
  GRADE_NAME_MAX_LENGTH,
  normalizePoint,
  PERCENT_MAX,
  REMARKS_MAX_LENGTH,
} from "./rules";

export const MARKS_GRADE_MESSAGES = {
  nameRequired: "Name is required",
  nameTooLong: `Name must be ${GRADE_NAME_MAX_LENGTH} characters or less`,
  duplicate: "A grade with this name already exists",
  pointRequired: "Point is required",
  pointRange: "Point must be between 0.00 and 5.00",
  fromRequired: "Percent From is required",
  fromRange: "Percent From must be a whole number from 0 to 100",
  uptoRequired: "Percent Upto is required",
  uptoRange: "Percent Upto must be a whole number from 0 to 100",
  uptoBeforeFrom: "Percent Upto must be greater than or equal to Percent From",
  remarksTooLong: `Remarks must be ${REMARKS_MAX_LENGTH} characters or less`,
  confirmDelete: (name: string) => `Delete grade ${name}?`,
} as const;

const M = MARKS_GRADE_MESSAGES;

/** A whole percent 0-100, typed ("80") or already parsed (80). */
function wholePercent(required: string, range: string) {
  return z
    .union([z.string(), z.number()], { error: required })
    .transform((value, ctx) => {
      const text = String(value).trim();
      if (text === "") {
        ctx.addIssue({ code: "custom", message: required });
        return z.NEVER;
      }
      if (!/^\d{1,3}$/.test(text) || Number(text) > PERCENT_MAX) {
        ctx.addIssue({ code: "custom", message: range });
        return z.NEVER;
      }
      return Number(text);
    });
}

export const marksGradeSchema = z
  .object({
    // Trimmed, spaces collapsed; unique ignoring case (the column's collation).
    name: z
      .string({ error: M.nameRequired })
      .transform(normalizeName)
      .pipe(
        z
          .string()
          .min(1, M.nameRequired)
          .max(GRADE_NAME_MAX_LENGTH, M.nameTooLong),
      ),
    // Saved as "4.50" into a Decimal column: never a float.
    point: z
      .string({ error: M.pointRequired })
      .trim()
      .min(1, M.pointRequired)
      .transform((value, ctx) => {
        const point = normalizePoint(value);
        if (point === null) {
          ctx.addIssue({ code: "custom", message: M.pointRange });
          return z.NEVER;
        }
        return point;
      }),
    percentFrom: wholePercent(M.fromRequired, M.fromRange),
    percentUpto: wholePercent(M.uptoRequired, M.uptoRange),
    remarks: z
      .string()
      .nullish()
      .transform((value) => value?.trim() || null)
      .pipe(z.string().max(REMARKS_MAX_LENGTH, M.remarksTooLong).nullable()),
    status: statusSchema,
  })
  .superRefine((values, ctx) => {
    if (values.percentFrom > values.percentUpto) {
      ctx.addIssue({
        code: "custom",
        path: ["percentUpto"],
        message: M.uptoBeforeFrom,
      });
    }
  });

export type MarksGradeInput = z.input<typeof marksGradeSchema>;
export type MarksGradeValues = z.output<typeof marksGradeSchema>;

/** A row of the list (Marks Grade 2.png); the point as "5.00". */
export type MarksGradeRow = {
  id: number;
  name: string;
  point: string;
  percentFrom: number;
  percentUpto: number;
  remarks: string | null;
  status: RecordStatusValue;
};
