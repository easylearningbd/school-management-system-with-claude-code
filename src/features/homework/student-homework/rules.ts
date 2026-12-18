// S-06 Student Homework (OQ-10): the pure rules of the student's list,
// detail page and submit action, shared by the browser and the server.
// A student submits once, until the end of the Submission Date in school
// time; choice answers are marked when they submit, the others by a
// teacher.
import { CLASS_ROUTINE_MESSAGES } from "@/features/routines/class-routine/rules";
import { SAVE_MAX_BYTES } from "@/lib/file-type";
import {
  ANSWER_TEXT_MAX,
  autoMark,
  type Decimal,
  evaluatedTotal,
  isChoiceType,
  isOpen,
  type MarkableQuestion,
  type QuestionTypeValue,
} from "../rules";

export const STUDENT_HOMEWORK_MESSAGES = {
  notEnrolled: CLASS_ROUTINE_MESSAGES.notEnrolled,
  notSubmitted: "Not Submitted Yet",
  submitted: "Submitted",
  closed: "Closed",
  evaluatedMarks: "Evaluated Marks:",
  notMarked: "Not marked yet",
  deadlinePassed: "The submission date has passed.",
  alreadySubmitted: "You have already submitted this homework.",
  answerEvery: "Answer every question before submitting",
  fileRequired: "Choose a file to submit",
  answerTooLong: `Answer must be ${ANSWER_TEXT_MAX} characters or less`,
  filesTooLarge: `Files in one submission can total ${SAVE_MAX_BYTES / 1024 / 1024} MB at most.`,
  confirmTitle: "Submit Homework",
  confirm: "You can submit only once. Submit now?",
  submittedToast: "Homework submitted successfully",
  gone: "This homework is no longer available.",
  changed:
    "This homework has changed since you opened it. Check your answers and submit again.",
  submitFailed: "Couldn't submit the homework. Try again.",
} as const;

const M = STUDENT_HOMEWORK_MESSAGES;

/**
 * Where the student stands with a homework (Student Dashboard/Homework
 * 2.png): submitted (the eye), not submitted and still open (the upload
 * icon), or not submitted and closed (the grey "Closed").
 */
export type SubmissionState = "SUBMITTED" | "OPEN" | "CLOSED";

export function submissionState(
  submitted: boolean,
  open: boolean,
): SubmissionState {
  if (submitted) return "SUBMITTED";
  return open ? "OPEN" : "CLOSED";
}

// ---------------------------------------------------------------- Answers

/** A question as the submit form and action check answers against it. */
export type AnswerableQuestion = {
  id: number;
  type: QuestionTypeValue;
  /** Its options' ids (choice questions). */
  optionIds: readonly number[];
};

/** One answer as typed: only the part its question's type uses counts. */
export type AnswerInput = {
  optionIds: readonly number[];
  text: string;
  hasFile: boolean;
};

/** Which part of an answer a problem belongs to, for the form. */
export type AnswerPart = "optionIds" | "text" | "file";

export type AnswerProblem = { part: AnswerPart; message: string };

/** The part of an answer a question type takes. */
export function answerPart(type: QuestionTypeValue): AnswerPart {
  if (isChoiceType(type)) return "optionIds";
  return type === "DESCRIPTIVE" ? "text" : "file";
}

/**
 * What is wrong with an answer, or null (OQ-10): Single Choice and True /
 * False take exactly one of the question's options, Multiple Choice one or
 * more (each once), Descriptive text up to 5000 characters, File Submission
 * a file. An option that isn't the question's means the page is out of
 * date.
 */
export function answerProblem(
  question: AnswerableQuestion,
  answer: AnswerInput,
): AnswerProblem | null {
  const part = answerPart(question.type);
  if (part === "text") {
    const text = answer.text.trim();
    if (text === "") return { part, message: M.answerEvery };
    return text.length > ANSWER_TEXT_MAX
      ? { part, message: M.answerTooLong }
      : null;
  }
  if (part === "file") {
    return answer.hasFile ? null : { part, message: M.answerEvery };
  }
  const chosen = answer.optionIds;
  if (chosen.length === 0) return { part, message: M.answerEvery };
  const known = new Set(question.optionIds);
  const valid =
    new Set(chosen).size === chosen.length &&
    chosen.every((id) => known.has(id)) &&
    (question.type === "MULTIPLE_CHOICE" || chosen.length === 1);
  return valid ? null : { part, message: M.changed };
}

/** A question as marking needs it: its type, mark and options. */
export type MarkedQuestion = AnswerableQuestion & MarkableQuestion;

/** An answer as stored (homework_answer and homework_answer_option). */
export type AnswerToStore = {
  questionId: number;
  optionIds: number[];
  /** Descriptive only: the text, trimmed. */
  answerText: string | null;
  /** File Submission only: the index of its file in the save's files. */
  fileIndex: number | null;
  /** Choice answers: marked now; the others: null until a teacher does. */
  mark: Decimal | null;
};

/** One answer per question, in the questions' order, with what it holds. */
export type QuizAnswers = readonly (AnswerInput & { questionId: number })[];

/**
 * The answers to store for a quiz, each marked (choice answers) or left
 * for a teacher, and the submission's evaluated marks: their total, or
 * null while any answer needs marking. Null when an answer is missing or
 * wrong (the schema shows which).
 */
export function answersToStore(
  questions: readonly MarkedQuestion[],
  answers: QuizAnswers,
): { answers: AnswerToStore[]; evaluatedMark: Decimal | null } | null {
  if (answers.length !== questions.length) return null;
  const stored: AnswerToStore[] = [];
  let fileIndex = 0;
  for (const [index, question] of questions.entries()) {
    const answer = answers[index];
    if (!answer || answer.questionId !== question.id) return null;
    if (answerProblem(question, answer) !== null) return null;
    const part = answerPart(question.type);
    stored.push({
      questionId: question.id,
      optionIds: part === "optionIds" ? [...answer.optionIds] : [],
      answerText: part === "text" ? answer.text.trim() : null,
      fileIndex: part === "file" ? fileIndex++ : null,
      mark: autoMark(question, part === "optionIds" ? answer.optionIds : []),
    });
  }
  return { answers: stored, evaluatedMark: evaluatedTotal(stored) };
}

/**
 * Whether the student may see a question's correct options: only once the
 * Submission Date has passed, never before (OQ-10). Both are ISO dates;
 * `today` is todayAtSchool().
 */
export function showsCorrectAnswers(
  submissionDate: string,
  today: string,
): boolean {
  return !isOpen(submissionDate, today);
}
