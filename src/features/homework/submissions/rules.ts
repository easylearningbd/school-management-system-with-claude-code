// Homework Submissions (OQ-10: teachers mark): the pure rules of the
// evaluation page, shared by its forms (in the browser) and the server
// actions. An evaluated mark is a Decimal from 0 to its maximum (the
// homework's marks, or a question's mark) with at most 2 decimals; a blank
// one means "not marked". Re-evaluating later is allowed.
import { parseObtainedMark } from "@/features/examination/marks-register/rules";
import { type Decimal, markLabel } from "../rules";
import { STUDENT_HOMEWORK_MESSAGES } from "../student-homework/rules";

export const SUBMISSION_MESSAGES = {
  submitted: STUDENT_HOMEWORK_MESSAGES.submitted,
  notSubmitted: STUDENT_HOMEWORK_MESSAGES.notSubmitted,
  notMarked: STUDENT_HOMEWORK_MESSAGES.notMarked,
  markTooHigh: (max: Decimal | string) =>
    `Marks can't be more than ${markLabel(max)}`,
  markNegative: "Marks can't be negative",
  markDecimals: "Marks can have at most 2 decimals",
  markInvalid: "Marks must be a number",
  /** "Pending (2 to mark)": a quiz with answers no one has marked yet. */
  pending: (count: number) => `Pending (${count} to mark)`,
  /** "12 / 30": submissions of the students who get the homework. */
  submittedOf: (submitted: number, total: number) => `${submitted} / ${total}`,
  noStudents: "No students in this class and section.",
  saved: "Marks saved successfully",
  stale: "Someone else saved these marks just now. Reload to see them.",
  gone: "This submission is no longer available.",
  saveFailed: "Marks could not be saved. Please try again.",
  loadFailed: "The answers could not be loaded. Please try again.",
  answersTitle: "Answers",
  autoMarked: "Marked automatically",
} as const;

const M = SUBMISSION_MESSAGES;

/**
 * What is wrong with a typed evaluated mark, or null: blank (not marked)
 * and a number from 0 to `max` with at most 2 decimals are fine.
 */
export function evaluationMarkProblem(
  text: string,
  max: Decimal | string,
): string | null {
  const mark = parseObtainedMark(text);
  if (mark === "") return null;
  if (mark === "negative") return M.markNegative;
  if (mark === "decimals") return M.markDecimals;
  if (mark === "invalid") return M.markInvalid;
  return mark.gt(max) ? M.markTooHigh(max) : null;
}

/** A typed mark that passed its check: null when blank (not marked). */
export function toEvaluationMark(text: string): Decimal | null {
  const mark = parseObtainedMark(text);
  if (mark === "") return null;
  if (typeof mark === "string") throw new Error("Not a valid mark");
  return mark;
}

/** Whether a typed mark says the same as the saved one ("66" = "66.00"). */
export function sameMark(text: string, saved: string | null): boolean {
  const mark = parseObtainedMark(text);
  if (mark === "" || saved === null) return mark === "" && saved === null;
  return typeof mark !== "string" && mark.eq(saved);
}

/** How many answers no one has marked yet. */
export function unmarkedCount(
  answers: readonly { mark: Decimal | string | null }[],
): number {
  return answers.filter((answer) => answer.mark === null).length;
}
