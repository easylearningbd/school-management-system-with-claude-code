// The Submissions page's forms (Documents: one evaluated mark per
// submission; Quiz: the hand-marked answers of one submission) and what the
// page shows. Each schema is built with its maximums: the form passes the
// ones it shows, the server the ones it reads from the database.
import * as z from "zod";
import type { HomeworkTypeValue, QuestionTypeValue } from "../rules";
import { evaluationMarkProblem } from "./rules";

const MAX_ROWS = 1000;

/** A mark as typed: blank, or text that evaluationMarkProblem checks. */
const markText = z.string().trim().max(20);

/**
 * When the page loaded the submission: its updated_at. A save from an
 * older copy is refused (someone else saved meanwhile).
 */
const loadedAt = z.string().min(1).max(40);

/** Documents: the changed rows' evaluated marks, each 0 to `max`. */
export function documentMarksSchema(max: string) {
  return z.object({
    rows: z
      .array(
        z
          .object({
            submissionId: z.number().int().positive(),
            updatedAt: loadedAt,
            mark: markText,
          })
          .superRefine((row, ctx) => {
            const problem = evaluationMarkProblem(row.mark, max);
            if (problem)
              ctx.addIssue({
                code: "custom",
                path: ["mark"],
                message: problem,
              });
          }),
      )
      .max(MAX_ROWS)
      .refine(
        (rows) =>
          new Set(rows.map((row) => row.submissionId)).size === rows.length,
      ),
  });
}

export type DocumentMarksInput = z.input<
  ReturnType<typeof documentMarksSchema>
>;
export type DocumentMarksValues = z.output<
  ReturnType<typeof documentMarksSchema>
>;

/** A hand-marked question (Descriptive, File Submission) and its mark. */
export type HandQuestion = { id: number; mark: string };

/**
 * Quiz: one submission's hand-marked answers, each 0 to its question's
 * mark. Every hand-marked question once, in `questions`' order (anything
 * else is an outdated form).
 */
export function answerMarksSchema(questions: readonly HandQuestion[]) {
  return z
    .object({
      updatedAt: loadedAt,
      marks: z
        .array(
          z.object({ questionId: z.number().int().positive(), mark: markText }),
        )
        .max(questions.length),
    })
    .superRefine((values, ctx) => {
      const shown = values.marks.map((entry) => entry.questionId);
      if (
        shown.length !== questions.length ||
        questions.some((question, index) => question.id !== shown[index])
      ) {
        ctx.addIssue({ code: "custom", path: ["root"], message: "changed" });
        return;
      }
      values.marks.forEach((entry, index) => {
        const question = questions[index];
        const problem = question
          ? evaluationMarkProblem(entry.mark, question.mark)
          : null;
        if (problem) {
          ctx.addIssue({
            code: "custom",
            path: ["marks", index, "mark"],
            message: problem,
          });
        }
      });
    });
}

export type AnswerMarksInput = z.input<ReturnType<typeof answerMarksSchema>>;
export type AnswerMarksValues = z.output<ReturnType<typeof answerMarksSchema>>;

// ---------------------------------------------------------------- Views

/** A stored file as a download link. */
export type FileView = { id: number; name: string };

/** One student's row of the table. */
export type SubmissionRow = {
  studentId: number;
  /** "Rahim Uddin - (1001)". */
  label: string;
  /** "Rahim Uddin": for the inputs' names. */
  name: string;
  submission: {
    id: number;
    /** "05 Dec 2026, 5:12 AM". */
    submittedAt: string;
    /** ISO, for the stale check. */
    updatedAt: string;
    /** Documents: the student's file. */
    file: FileView | null;
    /** "66", "12.50"; null until evaluated. */
    evaluatedMark: string | null;
    /** Quiz: the answers no one has marked yet. */
    unmarked: number;
  } | null;
};

/** The page: the homework's summary and its students. */
export type SubmissionsView = {
  homeworkId: number;
  type: HomeworkTypeValue;
  typeLabel: string;
  /** "Three (A)". */
  classSection: string;
  subjectName: string;
  /** "100", "12.50". */
  marks: string;
  date: string;
  submissionDate: string;
  submitted: number;
  rows: SubmissionRow[];
};

/** One question of a quiz submission, as the answers modal shows it. */
export type AnsweredQuestion = {
  id: number;
  text: string;
  type: QuestionTypeValue;
  typeLabel: string;
  /** The question's mark. */
  mark: string;
  /** Choice questions: every option, the student's and the correct ones. */
  options: { id: number; text: string; isCorrect: boolean; chosen: boolean }[];
  /** Descriptive: the student's text. */
  answerText: string | null;
  /** File Submission: the student's file. */
  file: FileView | null;
  /** The answer's mark; null until marked. */
  answerMark: string | null;
  /** Choice questions are marked on submit and read-only here. */
  auto: boolean;
};

/** "View answers": one quiz submission. */
export type SubmissionAnswers = {
  submissionId: number;
  /** "Rahim Uddin - (1001)". */
  studentLabel: string;
  updatedAt: string;
  questions: AnsweredQuestion[];
};
