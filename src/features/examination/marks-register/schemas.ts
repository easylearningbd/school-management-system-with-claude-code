// The Marks Register add and edit forms (A-24, T-09). The same schemas run in
// the form and again in the server actions. The checks of the marks need
// the assign's parts (each part's mark is its maximum), so they are added
// where the parts are known: in the form from the loaded grid
// (withGridChecks), on the server from the database (checkGrid, the same
// rules and the same field keys, "rows.3.marks.1.mark").
import * as z from "zod";
import { selectedId } from "@/features/routines/class-routine/schemas";
import type { FieldErrors } from "@/lib/action-result";
import { recordIdSchema } from "@/lib/record";
import {
  checkGrid,
  gridMessage,
  MARKS_REGISTER_MESSAGES,
  type GridPart,
} from "./rules";

const M = MARKS_REGISTER_MESSAGES;

/** More than any class or distribution has; they only cap a tampered request. */
const MAX_ROWS = 500;
const MAX_PARTS = 10;
const MARK_MAX_LENGTH = 20;

const markSchema = z.object({
  partId: recordIdSchema,
  // As typed: checkGrid reads it. A disabled input may send nothing.
  mark: z
    .string()
    .max(MARK_MAX_LENGTH, M.markRequired)
    .optional()
    .transform((text) => (text ?? "").trim()),
});

export const gridRowSchema = z.object({
  studentId: recordIdSchema,
  absent: z.boolean(),
  marks: z.array(markSchema).max(MAX_PARTS),
});

const rowsSchema = z.array(gridRowSchema).max(MAX_ROWS);

/** The Add page: the four choices (the subject's value is its exam assign) and the grid. */
export const createMarksRegisterSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  examTypeId: selectedId(M.examTypeRequired),
  examAssignId: selectedId(M.subjectRequired),
  rows: rowsSchema,
});

/** The Edit page: the grid, and the register's updated_at it was loaded at. */
export const updateMarksRegisterSchema = z.object({
  updatedAt: z.string().min(1).max(40),
  rows: rowsSchema,
});

/**
 * The grid's checks against `parts`, as issues: one under each wrong mark,
 * and the grid's message ("Fix the marks of 3 students", "Enter marks for
 * at least one student") under `rows`.
 */
export function withGridChecks<T extends z.ZodType<{ rows: unknown }>>(
  schema: T,
  parts: readonly GridPart[],
) {
  return schema.superRefine(
    (value, ctx) => {
      const parsed = rowsSchema.safeParse(
        (value as Record<string, unknown>).rows,
      );
      if (!parsed.success) return;
      const check = checkGrid(parsed.data, parts);
      for (const [key, message] of Object.entries(check.fieldErrors)) {
        ctx.addIssue({ code: "custom", path: pathOf(key), message });
      }
      const summary = gridMessage(check);
      if (summary)
        ctx.addIssue({ code: "custom", path: ["rows"], message: summary });
    },
    {
      when: (payload) =>
        typeof payload.value === "object" &&
        payload.value !== null &&
        Array.isArray((payload.value as Record<string, unknown>).rows),
    },
  );
}

/** "rows.3.marks.1.mark" → ["rows", 3, "marks", 1, "mark"]. */
function pathOf(key: string): (string | number)[] {
  return key
    .split(".")
    .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

export type CreateMarksRegisterInput = z.input<
  typeof createMarksRegisterSchema
>;
export type UpdateMarksRegisterInput = z.input<
  typeof updateMarksRegisterSchema
>;
export type CreateMarksRegisterValues = z.output<
  typeof createMarksRegisterSchema
>;
export type UpdateMarksRegisterValues = z.output<
  typeof updateMarksRegisterSchema
>;
export type GridRowValues = z.input<typeof gridRowSchema>;

/** Each issue under its full path ("rows.0.marks.1.mark"), the first one kept. */
export function marksFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "form";
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}
