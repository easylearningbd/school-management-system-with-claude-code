// A-10 Subject Assign form: Class, Section, Status and the subject-teacher
// rows. The same schema runs in the form and again in the server action.
import * as z from "zod";
import type { FieldErrors } from "@/lib/action-result";
import {
  parseRecordId,
  statusSchema,
  type RecordStatusValue,
} from "@/lib/record";
import type { SubjectCategoryValue, SubjectTypeValue } from "../subjects/rules";
import { rowField, SUBJECT_ASSIGN_MESSAGES } from "./rules";

const M = SUBJECT_ASSIGN_MESSAGES;

/** More rows than any class has subjects; it only caps a tampered request. */
const MAX_ROWS = 100;

/**
 * A select's value ("" until something is chosen) as a record id. A number
 * is accepted too, so the parsed values can be checked again on the server.
 */
function selectedId(message: string) {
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

// A user id (Better Auth: letters and digits). "" until a teacher is chosen;
// anything else that isn't an id can only be a tampered request.
const teacherIdSchema = z
  .string({ error: M.teacherRequired })
  .trim()
  // abort: no teacher chosen is only missing, not also "no longer exists".
  .min(1, { error: M.teacherRequired, abort: true })
  .max(191, M.teacherGone)
  .regex(/^[A-Za-z0-9_-]+$/, M.teacherGone);

const rowSchema = z.object({
  subjectId: selectedId(M.subjectRequired),
  teacherId: teacherIdSchema,
});

export const subjectAssignSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
  status: statusSchema,
  rows: z
    .array(rowSchema, { error: M.rowsRequired })
    .min(1, M.rowsRequired)
    .max(MAX_ROWS, M.tooManyRows)
    // A subject appears once per assign (BR-A3): the repeat gets the message.
    .superRefine((rows, ctx) => {
      const seen = new Set<number>();
      rows.forEach((row, index) => {
        if (seen.has(row.subjectId)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "subjectId"],
            message: M.duplicateSubject,
          });
        }
        seen.add(row.subjectId);
      });
    }),
});

export type SubjectAssignInput = z.input<typeof subjectAssignSchema>;
export type SubjectAssignValues = z.output<typeof subjectAssignSchema>;

/**
 * The schema's messages per field, rows included ("rows.1.subjectId"); a
 * message about the rows as a whole is under "rows".
 */
export function subjectAssignFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const [first, index, field] = issue.path;
    const key =
      first === "rows" &&
      typeof index === "number" &&
      (field === "subjectId" || field === "teacherId")
        ? rowField(index, field)
        : String(first ?? "form");
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/** One subject of an assign, as the "Subject And Teacher" popup shows it. */
export type SubjectAssignItemRow = {
  id: number;
  subjectName: string;
  subjectCode: string;
  category: SubjectCategoryValue;
  type: SubjectTypeValue;
  teacherName: string;
};

/** A row of the Subject Assign list (Subject Assign 2.png). */
export type SubjectAssignRow = {
  id: number;
  className: string;
  sectionName: string;
  status: RecordStatusValue;
  /** In the order they were added. */
  items: SubjectAssignItemRow[];
};

/** An assign as the edit page loads it. */
export type SubjectAssignRecord = {
  id: number;
  classId: number;
  sectionId: number;
  status: RecordStatusValue;
  rows: { subjectId: number; teacherId: string }[];
};

/** One choice of a select. */
export type Choice<Id extends number | string = number> = {
  id: Id;
  label: string;
};

/** The choices of the Subject and Teacher selects. */
export type SubjectAssignOptions = {
  subjects: Choice[];
  teachers: Choice<string>[];
};
