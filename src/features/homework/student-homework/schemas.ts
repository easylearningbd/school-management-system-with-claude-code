// S-06 the submit form's schema, built from the homework's questions: the
// same one checks the form in the browser and the action's FormData on the
// server (which builds it from the database's copy of the questions). A
// Documents homework takes one file; a Quiz an answer to every question.
import { z } from "zod";
import {
  optionalHomeworkFileSchema,
  SAVE_MAX_BYTES,
  totalBytes,
} from "@/lib/file-type";
import {
  ANSWER_TEXT_MAX,
  type HomeworkTypeValue,
  OPTION_COUNT_MAX,
  QUIZ_MAX_QUESTIONS,
  type QuestionTypeValue,
} from "../rules";
import {
  type AnswerableQuestion,
  answerPart,
  answerProblem,
  STUDENT_HOMEWORK_MESSAGES,
  type SubmissionState,
} from "./rules";

const M = STUDENT_HOMEWORK_MESSAGES;

/** Option ids as the form sends them (text), as numbers. */
const optionIdsSchema = z
  .array(z.union([z.string(), z.number()]), { error: M.changed })
  .max(OPTION_COUNT_MAX, { error: M.changed })
  .transform((values, ctx) => {
    const ids = values.map(Number);
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      ctx.addIssue({ code: "custom", message: M.changed });
      return z.NEVER;
    }
    return ids;
  });

const answerSchema = z.object({
  questionId: z.coerce.number({ error: M.changed }).int({ error: M.changed }),
  optionIds: optionIdsSchema,
  // The exact limit is on the trimmed text (answerProblem); this only
  // keeps a huge post out.
  text: z.string().max(ANSWER_TEXT_MAX * 4, { error: M.answerTooLong }),
  file: optionalHomeworkFileSchema,
});

/** What the form holds, and what a saved answer reads back as. */
function answerOf(value: unknown): {
  questionId: unknown;
  optionIds: number[];
  text: string;
  hasFile: boolean;
  file: File | undefined;
} {
  const answer = (value ?? {}) as Record<string, unknown>;
  const file = answer.file instanceof File ? answer.file : undefined;
  return {
    questionId: answer.questionId,
    optionIds: Array.isArray(answer.optionIds)
      ? answer.optionIds.map(Number).filter(Number.isSafeInteger)
      : [],
    text: typeof answer.text === "string" ? answer.text : "",
    hasFile: file !== undefined,
    file,
  };
}

/**
 * The submit form of a homework of `type` with `questions` (in their
 * order): a Documents homework needs its file; a Quiz an answer to every
 * question, of the kind its type takes (answerProblem). The files are
 * checked by content (5 MB each) and together are at most 20 MB.
 * Async (the file checks): run it with safeParseAsync.
 */
export function submissionSchema(
  type: HomeworkTypeValue,
  questions: readonly AnswerableQuestion[],
) {
  return z
    .object({
      file: optionalHomeworkFileSchema,
      answers: z.array(answerSchema).max(QUIZ_MAX_QUESTIONS),
    })
    .superRefine(
      (values, ctx) => {
        // Runs even when a field failed (`when`), so every message shows at
        // once: the values may be partly invalid.
        const raw = values as { file?: unknown; answers?: unknown };
        const answers = Array.isArray(raw.answers)
          ? raw.answers.map(answerOf)
          : [];
        if (type === "DOCUMENTS") {
          if (!(raw.file instanceof File)) {
            ctx.addIssue({
              code: "custom",
              path: ["file"],
              message: M.fileRequired,
            });
          }
          return;
        }
        if (answers.length !== questions.length) {
          ctx.addIssue({ code: "custom", path: ["root"], message: M.changed });
        }
        questions.forEach((question, index) => {
          const answer = answers[index];
          const problem =
            answer && Number(answer.questionId) === question.id
              ? answerProblem(question, answer)
              : { part: answerPart(question.type), message: M.changed };
          if (problem) {
            ctx.addIssue({
              code: "custom",
              path: ["answers", index, problem.part],
              message: problem.message,
            });
          }
        });
        if (totalBytes(answers.map((answer) => answer.file)) > SAVE_MAX_BYTES) {
          ctx.addIssue({
            code: "custom",
            path: ["root"],
            message: M.filesTooLarge,
          });
        }
      },
      { when: () => true },
    );
}

export type SubmissionInput = z.input<ReturnType<typeof submissionSchema>>;
export type SubmissionValues = z.output<ReturnType<typeof submissionSchema>>;

/**
 * What the page showed, sent with the answers: the homework's type and its
 * questions in order. The action refuses the answers when either has
 * changed since (the homework was edited while the page was open).
 */
export const SUBMISSION_SHAPE = {
  type: "homeworkType",
  questionIds: "questionIds",
} as const;

/** The FormData key of a part of the answer to question `questionId`. */
function answerKey(questionId: number, part: "option" | "text" | "file") {
  return `q${questionId}-${part}`;
}

/** The form's values as the action's FormData, with what the page showed. */
export function toSubmissionFormData(
  values: SubmissionValues,
  shown: { type: HomeworkTypeValue; questionIds: readonly number[] },
): FormData {
  const data = new FormData();
  data.append(SUBMISSION_SHAPE.type, shown.type);
  for (const id of shown.questionIds) {
    data.append(SUBMISSION_SHAPE.questionIds, String(id));
  }
  if (values.file) data.append("file", values.file);
  for (const answer of values.answers) {
    for (const id of answer.optionIds) {
      data.append(answerKey(answer.questionId, "option"), String(id));
    }
    if (answer.text !== "") {
      data.append(answerKey(answer.questionId, "text"), answer.text);
    }
    if (answer.file)
      data.append(answerKey(answer.questionId, "file"), answer.file);
  }
  return data;
}

/**
 * The action's FormData as the schema's input: the file, and an answer to
 * each of the homework's own questions (by the server's list, so an
 * answer to any other question is ignored), each with only the part its
 * question's type takes (a file sent with a Descriptive answer is
 * ignored too). The schema decides the rest.
 */
export function submissionInputFrom(
  data: FormData,
  type: HomeworkTypeValue,
  questions: readonly { id: number; type: QuestionTypeValue }[],
): Record<string, unknown> {
  const file = data.get("file");
  return {
    ...(type === "DOCUMENTS" && file !== null ? { file } : {}),
    answers:
      type === "QUIZ"
        ? questions.map((question) => {
            const part = answerPart(question.type);
            const text = data.get(answerKey(question.id, "text"));
            const answerFile = data.get(answerKey(question.id, "file"));
            return {
              questionId: question.id,
              optionIds:
                part === "optionIds"
                  ? data.getAll(answerKey(question.id, "option"))
                  : [],
              text: part === "text" && typeof text === "string" ? text : "",
              ...(part === "file" && answerFile !== null
                ? { file: answerFile }
                : {}),
            };
          })
        : [],
  };
}

// ---------------------------------------------------------------- Views

/** A row of the student's list (Student Dashboard/Homework 2.png). */
export type StudentHomeworkRow = {
  id: number;
  type: HomeworkTypeValue;
  typeLabel: string;
  subjectName: string;
  /** "08 Dec 2026". */
  date: string;
  submissionDate: string;
  marks: string;
  document: { id: number; name: string } | null;
  state: SubmissionState;
  /** "66" once evaluated, else null. */
  evaluatedMarks: string | null;
  /** "English 08 Dec 2026": how its buttons name it. */
  name: string;
};

/** A question on the detail page. */
export type StudentQuestionView = {
  id: number;
  text: string;
  type: QuestionTypeValue;
  typeLabel: string;
  /** "2", "12.50". */
  mark: string;
  options: {
    id: number;
    text: string;
    /** Null until the Submission Date has passed (never sent before). */
    isCorrect: boolean | null;
  }[];
};

/** The student's answer to one question, as submitted. */
export type StudentAnswerView = {
  optionIds: number[];
  text: string | null;
  file: { id: number; name: string } | null;
  /** "2" once marked, else null. */
  mark: string | null;
};

/** S-06 the detail page of one homework. */
export type StudentHomeworkDetail = Omit<
  StudentHomeworkRow,
  "evaluatedMarks"
> & {
  description: string | null;
  questions: StudentQuestionView[];
  submission: {
    /** "05 Dec 2026, 5:12 AM". */
    submittedAt: string;
    evaluatedMarks: string | null;
    file: { id: number; name: string } | null;
    /** By question id. */
    answers: Record<number, StudentAnswerView>;
  } | null;
};
