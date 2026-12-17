// The Exam Routine add / edit form (A-17, T-07). The same schema runs in the
// form and again in the server actions; the saved values are the parsed ones.
import * as z from "zod";
import { isCalendarDate } from "../class-routine/rules";
import { selectedId } from "../class-routine/schemas";
import { EXAM_ROUTINE_MESSAGES } from "./rules";

const M = EXAM_ROUTINE_MESSAGES;

/** More rows than any day has Exam slots; it only caps a tampered request. */
const MAX_ROWS = 50;

const rowSchema = z.object({
  subjectId: selectedId(M.subjectRequired),
  timeScheduleId: selectedId(M.timeRequired),
  classRoomId: selectedId(M.roomRequired),
});

/** The repeats of `field` among the rows: the later row gets `message`. */
function repeats(
  rows: readonly Record<string, unknown>[],
  field: "timeScheduleId" | "subjectId",
  message: string,
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<number>();
  rows.forEach((row, index) => {
    const value = row[field];
    // A row whose value didn't parse has its own message.
    if (typeof value !== "number") return;
    if (seen.has(value)) {
      ctx.addIssue({ code: "custom", path: [index, field], message });
    }
    seen.add(value);
  });
}

export const examRoutineSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  examTypeId: selectedId(M.typeRequired),
  // "YYYY-MM-DD", a real date (the input writes it so).
  examDate: z
    .string({ error: M.dateRequired })
    .trim()
    .min(1, M.dateRequired)
    .refine(isCalendarDate, M.dateInvalid),
  rows: z
    .array(rowSchema, { error: M.rowsRequired })
    .min(1, M.rowsRequired)
    .max(MAX_ROWS, M.tooManyRows)
    // Rule 2 (a time once per date) and rule 3 within the form (a subject
    // once per exam). It runs even while another field of a row is wrong
    // (`when`), so every message shows at once.
    .superRefine(
      (rows, ctx) => {
        repeats(rows, "timeScheduleId", M.timeRepeated, ctx);
        repeats(rows, "subjectId", M.subjectRepeated, ctx);
      },
      { when: (payload) => Array.isArray(payload.value) },
    ),
});

export type ExamRoutineInput = z.input<typeof examRoutineSchema>;
export type ExamRoutineValues = z.output<typeof examRoutineSchema>;

/** The View modal and the PDF ask for one exam: a class-section and exam type. */
export const examKeySchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  examTypeId: selectedId(M.typeRequired),
});
