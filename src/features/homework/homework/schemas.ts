// A-27 Homework Add / Edit. The same schema runs in the form and again in
// the server action; the saved values are the parsed ones. The form sends
// them as FormData (a file can only travel so), and every field also
// accepts its own output. Async (the document's content check): run it
// with parseAsync / safeParseAsync.
import * as z from "zod";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { optionalHomeworkFileSchema } from "@/lib/file-type";
import {
  parseRecordId,
  statusSchema,
  type RecordStatusValue,
} from "@/lib/record";
import {
  DESCRIPTION_MAX,
  HOMEWORK_MESSAGES,
  HOMEWORK_TYPES,
  homeworkMarksMessage,
  type HomeworkTypeValue,
  QUIZ_MAX_QUESTIONS,
  submissionDateMessage,
  toMark,
} from "../rules";

const H = HOMEWORK_MESSAGES;

const typeSchema = z
  .string({ error: H.typeRequired })
  .pipe(z.enum(HOMEWORK_TYPES, { error: H.typeRequired }));

/**
 * A required "YYYY-MM-DD" date. No check aborts (`abort: true` would skip
 * the cross-field checks below, so one submit wouldn't show every problem).
 */
function dateSchema(required: string) {
  return z
    .string({ error: required })
    .trim()
    .transform((value, ctx) => {
      if (value === "") {
        ctx.addIssue({ code: "custom", message: required });
        return z.NEVER;
      }
      if (!isCalendarDate(value)) {
        ctx.addIssue({ code: "custom", message: H.dateInvalid });
        return z.NEVER;
      }
      return value;
    });
}

/** The ticked questions, as ids ("12" from a FormData, or 12). */
const questionIdsSchema = z
  .array(z.union([z.string(), z.number()]))
  // A list far over the limit is refused before it is read.
  .max(QUIZ_MAX_QUESTIONS * 4, H.tooManyQuestions)
  .default([])
  .transform((ids, ctx) => {
    const parsed = ids.map((id) => parseRecordId(String(id).trim()));
    if (parsed.some((id) => id === null)) {
      ctx.addIssue({ code: "custom", message: H.questionGone });
      return z.NEVER;
    }
    return [...new Set(parsed as number[])];
  });

const fields = {
  classId: selectedId(H.classRequired),
  sectionId: selectedId(H.sectionRequired),
  subjectId: selectedId(H.subjectRequired),
  type: typeSchema,
  // Documents: typed, checked below. Quiz: the questions' sum, which the
  // server works out again; what the form sends is not used.
  marks: z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((value) =>
      value === undefined || value === null ? "" : String(value).trim(),
    ),
  status: statusSchema,
  date: dateSchema(H.dateRequired),
  submissionDate: dateSchema(H.submissionDateRequired),
  description: z
    .string()
    // A paste far over the limit is cut before it is checked.
    .max(DESCRIPTION_MAX * 4, H.descriptionTooLong)
    .optional()
    .transform((value, ctx) => {
      const text = (value ?? "").trim();
      if (text.length > DESCRIPTION_MAX) {
        ctx.addIssue({ code: "custom", message: H.descriptionTooLong });
        return z.NEVER;
      }
      return text === "" ? null : text;
    }),
  document: optionalHomeworkFileSchema,
  // Edit: the saved document goes (and no new one is chosen).
  removeDocument: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((value) => value === true || value === "true"),
  questionIds: questionIdsSchema,
};

export const homeworkSchema = z
  .object(fields)
  // Across fields, and even when another field failed, so one submit shows
  // every problem. Each check reads only a value that is what it expects.
  .superRefine(
    (values, ctx) => {
      const add = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });
      const type = typeSchema.safeParse(values.type);
      if (type.success && type.data === "DOCUMENTS") {
        const marks = typeof values.marks === "string" ? values.marks : "";
        const problem = homeworkMarksMessage(marks);
        if (problem) add("marks", problem);
      }
      if (type.success && type.data === "QUIZ") {
        const ids = Array.isArray(values.questionIds) ? values.questionIds : [];
        if (ids.length === 0) add("questionIds", H.questionsRequired);
        else if (ids.length > QUIZ_MAX_QUESTIONS) {
          add("questionIds", H.tooManyQuestions);
        }
      }
      const date = typeof values.date === "string" ? values.date : "";
      const until =
        typeof values.submissionDate === "string" ? values.submissionDate : "";
      if (isCalendarDate(date) && isCalendarDate(until)) {
        const problem = submissionDateMessage(date, until);
        if (problem) add("submissionDate", problem);
      }
    },
    { when: () => true },
  )
  .transform((values) => {
    const quiz = values.type === "QUIZ";
    return {
      ...values,
      // Documents: "12.50". Quiz: worked out from the questions on save.
      marks: quiz ? null : toMark(values.marks).toFixed(2),
      questionIds: quiz ? values.questionIds : [],
    };
  });

export type HomeworkInput = z.input<typeof homeworkSchema>;
export type HomeworkValues = z.output<typeof homeworkSchema>;

/** Every field the form sends, in the form's order. */
export const HOMEWORK_FORM_FIELDS = Object.keys(
  fields,
) as (keyof typeof fields)[];

/**
 * The parsed form as the FormData the server action takes: files can only
 * travel in a FormData. Empty fields and an unchosen file are left out; each
 * question is one questionIds entry.
 */
export function toHomeworkFormData(values: HomeworkValues): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value instanceof File) data.append(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) data.append(key, String(item));
    } else if (typeof value === "string" || typeof value === "number") {
      data.append(key, String(value));
    } else if (typeof value === "boolean") data.append(key, String(value));
  }
  return data;
}

/**
 * The server action's FormData as the schema's input: only the form's own
 * fields, each as sent (a string, or a file). The schema decides the rest.
 */
export function homeworkInputFrom(data: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of HOMEWORK_FORM_FIELDS) {
    if (key === "questionIds") {
      input[key] = data.getAll(key);
      continue;
    }
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
  return input;
}

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** A question the Question List card offers (Homework Add Quiz.png). */
export type QuestionChoice = {
  id: number;
  groupId: number;
  text: string;
  typeLabel: string;
  /** "2", "12.50", as the table shows it. */
  mark: string;
};

/** What the Add and Edit pages offer. */
export type HomeworkFormOptions = {
  classes: ClassSectionChoice[];
  /** By `${classId}-${sectionId}`: the subjects of its active Subject Assign. */
  subjects: Record<string, Choice[]>;
  /** The groups with questions to choose, by name. */
  groups: Choice[];
  questions: QuestionChoice[];
};

/** A homework as its edit page opens it. */
export type HomeworkForEdit = {
  id: number;
  classId: number;
  sectionId: number;
  subjectId: number;
  type: HomeworkTypeValue;
  /** "100", "12.50". */
  marks: string;
  status: RecordStatusValue;
  /** "YYYY-MM-DD". */
  date: string;
  submissionDate: string;
  description: string;
  document: { id: number; name: string } | null;
  questionIds: number[];
  /** It has submissions: class, subject, type, marks and questions stay. */
  locked: boolean;
};

/** A quiz question as the "?" dialog shows it. */
export type HomeworkQuestionView = {
  id: number;
  text: string;
  typeLabel: string;
  mark: string;
  options: { text: string; isCorrect: boolean }[];
};

/** A row of the Homework list (Homework 2.png). */
export type HomeworkRow = {
  id: number;
  type: HomeworkTypeValue;
  typeLabel: string;
  /** "Three (A)". */
  classSection: string;
  subjectName: string;
  /** "08 Dec 2026". */
  date: string;
  submissionDate: string;
  marks: string;
  document: { id: number; name: string } | null;
  /** Quiz only: its questions, for the "?" dialog. */
  questions: HomeworkQuestionView[] | null;
  /** "Three (A) English 08 Dec 2026": how its buttons name it. */
  name: string;
};
