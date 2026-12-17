// The Class Routine forms: the period modal (T-04) and the Add page (A-15,
// T-05). The same schemas run in the forms and again in the server actions.
import * as z from "zod";
import type { FieldErrors } from "@/lib/action-result";
import { parseRecordId } from "@/lib/record";
import { CLASS_ROUTINE_MESSAGES, WEEKDAYS } from "./rules";

const M = CLASS_ROUTINE_MESSAGES;

/** More rows than any day has slots; it only caps a tampered request. */
const MAX_ROWS = 50;

/**
 * A select's value ("" until something is chosen) as a record id. A number
 * is accepted too, so the parsed values can be checked again on the server.
 * The exam routine's forms use it too.
 */
export function selectedId(message: string) {
  return z
    .union([z.string(), z.number()], { error: message })
    .transform((value, ctx) => {
      const id = parseRecordId(String(value).trim());
      if (id === null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return id;
    });
}

/** An optional select ("" for none: no shift, or auto-assign the room) as an id or null. */
function optionalId(message: string) {
  return z
    .union([z.string(), z.number(), z.null()], { error: message })
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value === null) return null;
      const text = String(value).trim();
      if (text === "") return null;
      const id = parseRecordId(text);
      if (id === null) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return id;
    });
}

// Text in (a select starts at ""), one of the week's days out.
const daySchema = z
  .string({ error: M.dayRequired })
  .pipe(z.enum(WEEKDAYS, { error: M.dayRequired }));

/** The modal's own fields: Subject and Room No (empty = auto-assign). */
export const periodChangeSchema = z.object({
  subjectId: selectedId(M.subjectRequired),
  classRoomId: optionalId(M.roomGone),
});

/** A new period from the calendar: the cell gives the day and time. */
export const periodSchema = periodChangeSchema.extend({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  shiftId: optionalId(M.shiftGone),
  day: daySchema,
  timeScheduleId: selectedId(M.timeRequired),
});

/** Where a card was dropped. */
export const periodMoveSchema = z.object({
  day: daySchema,
  timeScheduleId: selectedId(M.timeGone),
});

const rowSchema = z.object({
  subjectId: selectedId(M.subjectRequired),
  timeScheduleId: selectedId(M.timeRequired),
  classRoomId: optionalId(M.roomGone),
});

/** The Add page: one class-section and day, and its periods. */
export const dayPeriodsSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  shiftId: optionalId(M.shiftGone),
  day: daySchema,
  rows: z
    .array(rowSchema, { error: M.rowsRequired })
    .min(1, M.rowsRequired)
    .max(MAX_ROWS, M.tooManyRows)
    // A slot is used once per routine day (BR-R1): the repeat gets the
    // message. It runs even while another field of a row is still wrong
    // (`when`), so every message shows at once; a row whose time didn't
    // parse is skipped.
    .superRefine(
      (rows, ctx) => {
        const seen = new Set<number>();
        rows.forEach((row, index) => {
          const time: unknown = row.timeScheduleId;
          if (typeof time !== "number") return;
          if (seen.has(time)) {
            ctx.addIssue({
              code: "custom",
              path: [index, "timeScheduleId"],
              message: M.timeRepeated,
            });
          }
          seen.add(time);
        });
      },
      { when: (payload) => Array.isArray(payload.value) },
    ),
});

export type PeriodChangeInput = z.input<typeof periodChangeSchema>;
export type PeriodChangeValues = z.output<typeof periodChangeSchema>;
export type PeriodValues = z.output<typeof periodSchema>;
export type DayPeriodsInput = z.input<typeof dayPeriodsSchema>;
export type DayPeriodsValues = z.output<typeof dayPeriodsSchema>;

/** The fields of an Add page row. */
export type RowField =
  "subjectId" | "teacherId" | "timeScheduleId" | "classRoomId";

/** The field a row's message goes under, as the form names it. */
export function rowField(
  index: number,
  field: RowField,
): `rows.${number}.${RowField}` {
  return `rows.${index}.${field}`;
}

const ROW_FIELDS: readonly string[] = [
  "subjectId",
  "teacherId",
  "timeScheduleId",
  "classRoomId",
];

/**
 * The schema's messages per field, rows included ("rows.1.timeScheduleId");
 * a message about the rows as a whole is under "rows".
 */
export function routineFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const [first, index, field] = issue.path;
    const key =
      first === "rows" &&
      typeof index === "number" &&
      typeof field === "string" &&
      ROW_FIELDS.includes(field)
        ? `rows.${index}.${field}`
        : String(first ?? "form");
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}
