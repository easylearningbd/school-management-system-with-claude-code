// A-30 Question Create / Edit. The same schema runs in the form and again in
// the server action; the saved values are the parsed ones. The form sends
// the parsed values, so every field also accepts its own output (the group
// as a number, the mark as "2.00", Total Option as a number).
import * as z from "zod";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import {
  OPTION_COUNT_MAX,
  QUESTION_MESSAGES,
  QUESTION_TEXT_MAX,
  QUESTION_TYPES,
  questionAnswerProblems,
  questionMarkMessage,
  questionTextMessage,
  type QuestionTypeValue,
  toMark,
  TRUE_FALSE_OPTIONS,
} from "../rules";

const Q = QUESTION_MESSAGES;

/** Total Option: "" until chosen, then "2"…"6" (or the number itself). */
const optionCountSchema = z
  .union([z.string(), z.number(), z.null()])
  .transform((value) => {
    const text = value === null ? "" : String(value).trim();
    if (!/^\d$/.test(text)) return null;
    return Number(text);
  });

// "" until a type is chosen.
const typeSchema = z
  .string({ error: Q.typeRequired })
  .pipe(z.enum(QUESTION_TYPES, { error: Q.typeRequired }));

const answerFields = {
  optionCount: optionCountSchema,
  options: z.array(z.string().max(1000)).max(OPTION_COUNT_MAX).default([]),
  correct: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(OPTION_COUNT_MAX - 1),
    )
    .max(OPTION_COUNT_MAX)
    .default([]),
};

/**
 * The answer card alone: True / False always has the options True and
 * False; the other types keep only what their card shows.
 */
const answerCardSchema = z
  .object({ type: typeSchema, ...answerFields })
  .transform((values) => answerCardOf(values));

export const questionSchema = z
  .object({
    type: typeSchema,
    questionGroupId: selectedId(Q.groupRequired),
    status: statusSchema,
    // Saved as "2.00" into a Decimal column: never a float.
    mark: z
      .union([z.string(), z.number()], { error: Q.markInvalid })
      .transform((value, ctx) => {
        const text = String(value).trim();
        const problem = questionMarkMessage(text);
        if (problem) {
          ctx.addIssue({ code: "custom", message: problem });
          return z.NEVER;
        }
        return toMark(text).toFixed(2);
      }),
    questionText: z
      .string({ error: Q.questionRequired })
      // A paste far over the limit is cut before it is checked.
      .max(QUESTION_TEXT_MAX * 4, Q.questionTooLong)
      .transform((value, ctx) => {
        const problem = questionTextMessage(value);
        if (problem) {
          ctx.addIssue({ code: "custom", message: problem });
          return z.NEVER;
        }
        return value.trim();
      }),
    ...answerFields,
  })
  // The answer card is checked even when another field failed, so one
  // submit shows every problem. It reads the card through its own schema,
  // as a failed parse may leave the other values as they were sent.
  .superRefine(
    (values, ctx) => {
      const card = answerCardSchema.safeParse(values);
      if (!card.success) return;
      for (const problem of questionAnswerProblems(card.data)) {
        ctx.addIssue({ code: "custom", ...problem });
      }
    },
    { when: () => true },
  )
  .transform((values) => answerCardOf(values));

/** The answer fields a type has; True / False's options are fixed. */
function answerCardOf<
  T extends {
    type: QuestionTypeValue;
    optionCount: number | null;
    options: string[];
    correct: number[];
  },
>(values: T): T {
  if (values.type === "TRUE_FALSE") {
    return { ...values, optionCount: null, options: [...TRUE_FALSE_OPTIONS] };
  }
  if (values.type === "DESCRIPTIVE" || values.type === "FILE_SUBMISSION") {
    return { ...values, optionCount: null };
  }
  return values;
}

export type QuestionInput = z.input<typeof questionSchema>;
export type QuestionValues = z.output<typeof questionSchema>;

/** A row of the Question List (Question List 2.png). */
export type QuestionRow = {
  id: number;
  groupName: string;
  typeLabel: string;
  questionText: string;
  /** "2", "12.50". */
  mark: string;
  status: RecordStatusValue;
};

/** A question as its edit page opens it. */
export type QuestionForEdit = {
  id: number;
  type: QuestionTypeValue;
  questionGroupId: number;
  status: RecordStatusValue;
  /** As typed: "2", "12.50". */
  mark: string;
  questionText: string;
  options: { optionText: string; isCorrect: boolean }[];
  /** Used in a homework: only its status can change. */
  locked: boolean;
};

/** A question group the form offers. */
export type GroupChoice = { id: number; name: string };
