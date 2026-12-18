// Homework and question bank (PRD A-26-A-30, T-10, T-11, S-06; BR-H1-H3;
// OQ-10, OQ-11): the pure rules, shared by the forms (in the browser) and
// the server actions. Marks are Decimal (Prisma's browser build of
// decimal.js), never floats, and show as Exam Assign marks do ("100",
// "12.50").
import { Prisma } from "@/generated/prisma/browser";
import {
  type Decimal,
  markLabel,
  parseMark,
} from "@/features/examination/exam-assign/rules";
import { normalizeName } from "@/lib/name-status";

export { markLabel };
export type { Decimal };

// ---------------------------------------------------------------- Types

/** OQ-11: the answer formats of a question, in the design's order. */
export const QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "TRUE_FALSE",
  "DESCRIPTIVE",
  "FILE_SUBMISSION",
] as const;
export type QuestionTypeValue = (typeof QUESTION_TYPES)[number];

/** Question Create Type.png and Question List 2.png. */
export const QUESTION_TYPE_LABEL: Record<QuestionTypeValue, string> = {
  SINGLE_CHOICE: "Single Choice",
  MULTIPLE_CHOICE: "Multiple Choice",
  TRUE_FALSE: "True / False",
  DESCRIPTIVE: "Descriptive",
  FILE_SUBMISSION: "File Submission",
};

/** OQ-10: a Documents homework takes a file, a Quiz an answer per question. */
export const HOMEWORK_TYPES = ["DOCUMENTS", "QUIZ"] as const;
export type HomeworkTypeValue = (typeof HOMEWORK_TYPES)[number];

export const HOMEWORK_TYPE_LABEL: Record<HomeworkTypeValue, string> = {
  DOCUMENTS: "Documents",
  QUIZ: "Quiz",
};

/** The question types the system marks by itself when a student submits. */
export function isChoiceType(type: QuestionTypeValue): boolean {
  return (
    type === "SINGLE_CHOICE" ||
    type === "MULTIPLE_CHOICE" ||
    type === "TRUE_FALSE"
  );
}

/** The types whose options the teacher types (Total Option, Option 1…n). */
export function hasTypedOptions(type: QuestionTypeValue): boolean {
  return type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE";
}

// ---------------------------------------------------------------- Limits

export const QUESTION_TEXT_MAX = 1000;
export const OPTION_COUNT_MIN = 2;
export const OPTION_COUNT_MAX = 6;
export const OPTION_TEXT_MAX = 255;
/** A mark, and a homework's marks, are at most this (DECIMAL(6,2)). */
export const MARK_MAX = 1000;
export const DESCRIPTION_MAX = 5000;
export const ANSWER_TEXT_MAX = 5000;
export const QUIZ_MIN_QUESTIONS = 1;
export const QUIZ_MAX_QUESTIONS = 50;
/** A True / False question's options, in this order. */
export const TRUE_FALSE_OPTIONS = ["True", "False"] as const;

/** The Total Option choices: 2 to 6. */
export const OPTION_COUNTS: readonly number[] = Array.from(
  { length: OPTION_COUNT_MAX - OPTION_COUNT_MIN + 1 },
  (_, index) => OPTION_COUNT_MIN + index,
);

// ---------------------------------------------------------------- Messages

export const QUESTION_MESSAGES = {
  typeRequired: "Select a question type",
  groupRequired: "Select a question group",
  questionRequired: "Question is required",
  questionTooLong: `Question must be ${QUESTION_TEXT_MAX} characters or less`,
  markInvalid: "Mark must be a number greater than 0",
  markDecimals: "Mark can have at most 2 decimals",
  markTooHigh: `Mark can't be more than ${MARK_MAX}`,
  optionCountRequired: "Select the number of options",
  optionRequired: (n: number) => `Option ${n} is required`,
  optionTooLong: (n: number) =>
    `Option ${n} must be ${OPTION_TEXT_MAX} characters or less`,
  optionRepeated: "Each option must be different",
  answerRequired: "Choose the correct answer",
  answersRequired: "Choose at least one correct answer",
  noOptions: "This question type has no options",
  noAnswerNeeded: "No answer needed. A teacher marks this question by hand.",
  groupGone: "The selected question group is no longer available",
  created: "Question created successfully",
  updated: "Question updated successfully",
  deleted: "Question deleted successfully",
  inUse: "This question is used in homework and can't be deleted.",
  locked: "This question is used in homework, so only its status can change.",
} as const;

export const HOMEWORK_MESSAGES = {
  classRequired: "Select a class",
  sectionRequired: "Select a section",
  subjectRequired: "Select a subject",
  typeRequired: "Select a homework type",
  marksInvalid: "Marks must be a number greater than 0",
  marksDecimals: "Marks can have at most 2 decimals",
  marksTooHigh: `Marks can't be more than ${MARK_MAX}`,
  dateRequired: "Date is required",
  submissionDateRequired: "Submission Date is required",
  dateInvalid: "Enter the date as YYYY-MM-DD",
  submissionBeforeDate: "Submission Date can't be before Date",
  questionsRequired: "Select at least one question",
  tooManyQuestions: `A quiz can have at most ${QUIZ_MAX_QUESTIONS} questions`,
  descriptionTooLong: `Description must be ${DESCRIPTION_MAX} characters or less`,
  classGone: "The selected class is no longer available",
  sectionGone: "The selected section is no longer available for this class",
  subjectNotAssigned: (subject: string, classSection: string) =>
    `${subject} is not in the active Subject Assign of ${classSection}.`,
  questionGone:
    "A selected question is no longer available. Choose the questions again.",
  created: "Homework created successfully",
  updated: "Homework updated successfully",
  deleted: "Homework deleted successfully",
  hasSubmissions: "This homework has submissions and can't be deleted.",
  locked:
    "Students have submitted this homework, so its class, subject, type, marks and questions can't change.",
  /** Subject Assign may not take away a subject with homework (BR-G3). */
  subjectHasHomework: (subject: string, classSection: string) =>
    `${subject} has homework in ${classSection}. Delete it first.`,
} as const;

const Q = QUESTION_MESSAGES;
const H = HOMEWORK_MESSAGES;

// ---------------------------------------------------------------- Marks

/**
 * What is wrong with a typed mark, or null when it is a number greater
 * than 0 with at most 2 decimals and at most MARK_MAX.
 */
function markProblem(
  text: string,
  messages: { invalid: string; decimals: string; tooHigh: string },
): string | null {
  const mark = parseMark(text);
  if (mark === "invalid") return messages.invalid;
  if (mark === "decimals") return messages.decimals;
  return mark.gt(MARK_MAX) ? messages.tooHigh : null;
}

/** A question's Mark *. */
export function questionMarkMessage(text: string): string | null {
  return markProblem(text, {
    invalid: Q.markInvalid,
    decimals: Q.markDecimals,
    tooHigh: Q.markTooHigh,
  });
}

/** A Documents homework's Marks *. */
export function homeworkMarksMessage(text: string): string | null {
  return markProblem(text, {
    invalid: H.marksInvalid,
    decimals: H.marksDecimals,
    tooHigh: H.marksTooHigh,
  });
}

/** A typed mark that passed its check, as a Decimal. */
export function toMark(text: string): Decimal {
  const mark = parseMark(text);
  if (typeof mark === "string") throw new Error("Not a valid mark");
  return mark;
}

/** A Quiz homework's marks: the sum of its questions' marks. */
export function quizMarks(
  questions: readonly { mark: Decimal | string }[],
): Decimal {
  return questions.reduce(
    (sum, question) => sum.plus(question.mark),
    new Prisma.Decimal(0),
  );
}

// ---------------------------------------------------------------- Questions

/** "Question *": 1 to 1000 characters once trimmed. */
export function questionTextMessage(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "") return Q.questionRequired;
  return trimmed.length > QUESTION_TEXT_MAX ? Q.questionTooLong : null;
}

/** A question's answer card as the form holds it. */
export type QuestionAnswerInput = {
  type: QuestionTypeValue;
  /** Total Option (Single and Multiple Choice); null until chosen. */
  optionCount: number | null;
  /** Option 1…n as typed (Single and Multiple Choice). */
  options: readonly string[];
  /** The indexes of the correct options. */
  correct: readonly number[];
};

/** A problem of one field of a form: where it goes, and its message. */
export type FieldProblem = { path: (string | number)[]; message: string };

/** How options compare: ignoring case and extra spaces. */
function optionKey(text: string): string {
  return normalizeName(text).toLowerCase();
}

/**
 * The answer card's problems (OQ-11): Total Option 2-6, every option 1-255
 * characters and different from the others (ignoring case and spaces);
 * Single Choice exactly one correct answer, Multiple Choice at least one;
 * True / False the options True and False with one correct; Descriptive and
 * File Submission no options at all.
 */
export function questionAnswerProblems(
  input: QuestionAnswerInput,
): FieldProblem[] {
  const { type, optionCount, options, correct } = input;
  if (type === "DESCRIPTIVE" || type === "FILE_SUBMISSION") {
    return options.length > 0 || correct.length > 0
      ? [{ path: ["type"], message: Q.noOptions }]
      : [];
  }
  const correctOk =
    new Set(correct).size === correct.length &&
    correct.every((index) => Number.isInteger(index) && index >= 0);
  if (type === "TRUE_FALSE") {
    const sameOptions =
      options.length === TRUE_FALSE_OPTIONS.length &&
      options.every((text, index) => text === TRUE_FALSE_OPTIONS[index]);
    const oneCorrect =
      correctOk && correct.length === 1 && (correct[0] ?? 2) < 2;
    return sameOptions && oneCorrect
      ? []
      : [{ path: ["correct"], message: Q.answerRequired }];
  }

  // Single and Multiple Choice: the options the teacher typed.
  if (
    optionCount === null ||
    !OPTION_COUNTS.includes(optionCount) ||
    options.length !== optionCount
  ) {
    return [{ path: ["optionCount"], message: Q.optionCountRequired }];
  }
  const problems: FieldProblem[] = [];
  const seen = new Set<string>();
  options.forEach((text, index) => {
    const trimmed = text.trim();
    const path = ["options", index];
    if (trimmed === "") {
      problems.push({ path, message: Q.optionRequired(index + 1) });
    } else if (trimmed.length > OPTION_TEXT_MAX) {
      problems.push({ path, message: Q.optionTooLong(index + 1) });
    } else if (seen.has(optionKey(trimmed))) {
      problems.push({ path, message: Q.optionRepeated });
    }
    seen.add(optionKey(trimmed));
  });
  const inRange = correctOk && correct.every((index) => index < optionCount);
  if (type === "SINGLE_CHOICE" && !(inRange && correct.length === 1)) {
    problems.push({ path: ["correct"], message: Q.answerRequired });
  }
  if (type === "MULTIPLE_CHOICE" && !(inRange && correct.length >= 1)) {
    problems.push({ path: ["correct"], message: Q.answersRequired });
  }
  return problems;
}

/** An option as stored: its text, whether it is right, and its place. */
export type StoredOption = {
  optionText: string;
  isCorrect: boolean;
  sortOrder: number;
};

/**
 * The options a valid answer card saves: the typed ones trimmed (spaces
 * inside made one), True and False for True / False, none otherwise.
 */
export function optionsToStore(input: QuestionAnswerInput): StoredOption[] {
  const texts =
    input.type === "TRUE_FALSE"
      ? [...TRUE_FALSE_OPTIONS]
      : hasTypedOptions(input.type)
        ? input.options.map(normalizeName)
        : [];
  return texts.map((optionText, index) => ({
    optionText,
    isCorrect: input.correct.includes(index),
    sortOrder: index + 1,
  }));
}

// ---------------------------------------------------------------- Marking

/** A question as auto-marking needs it. */
export type MarkableQuestion = {
  type: QuestionTypeValue;
  mark: Decimal | string;
  options: readonly { id: number; isCorrect: boolean }[];
};

/**
 * The mark of a choice answer (OQ-10): the question's full mark when the
 * chosen options are exactly the correct ones (Single Choice and True /
 * False: the one correct option), otherwise 0, a partly right Multiple
 * Choice too. Descriptive and File Submission answers are marked by hand:
 * null.
 */
export function autoMark(
  question: MarkableQuestion,
  selectedOptionIds: readonly number[],
): Decimal | null {
  if (!isChoiceType(question.type)) return null;
  const correct = new Set(
    question.options
      .filter((option) => option.isCorrect)
      .map((option) => option.id),
  );
  const chosen = new Set(selectedOptionIds);
  const exact =
    correct.size > 0 &&
    chosen.size === selectedOptionIds.length &&
    chosen.size === correct.size &&
    [...chosen].every((id) => correct.has(id));
  const right =
    question.type === "MULTIPLE_CHOICE" ? exact : exact && chosen.size === 1;
  return new Prisma.Decimal(right ? question.mark : 0);
}

/**
 * A submission's evaluated marks: the sum of its answers' marks, or null
 * while any answer is not marked yet.
 */
export function evaluatedTotal(
  answers: readonly { mark: Decimal | string | null }[],
): Decimal | null {
  let total = new Prisma.Decimal(0);
  for (const answer of answers) {
    if (answer.mark === null) return null;
    total = total.plus(answer.mark);
  }
  return total;
}

// ---------------------------------------------------------------- Dates

/**
 * Whether a homework still takes submissions (OQ-10): until the end of its
 * Submission Date in school time. Both are ISO dates ("2026-12-15"), so
 * they compare as text; `today` is todayAtSchool().
 */
export function isOpen(submissionDate: string, today: string): boolean {
  return today <= submissionDate;
}

/** BR-H2: the Submission Date is on or after the Date. */
export function submissionDateMessage(
  date: string,
  submissionDate: string,
): string | null {
  if (date === "" || submissionDate === "") return null;
  return submissionDate < date ? H.submissionBeforeDate : null;
}

// ---------------------------------------------------------------- Locks

/** What a question is, for the lock check: everything but its status. */
export type QuestionContent = {
  type: QuestionTypeValue;
  questionGroupId: number;
  mark: Decimal | string;
  questionText: string;
  options: readonly { optionText: string; isCorrect: boolean }[];
};

/**
 * Whether an edit changes more than the status of a question used in
 * homework (only its status may change). Texts compare as saved: trimmed,
 * spaces inside made one; marks as numbers.
 */
export function questionLockViolated(
  current: QuestionContent,
  next: QuestionContent,
): boolean {
  return (
    current.type !== next.type ||
    current.questionGroupId !== next.questionGroupId ||
    !new Prisma.Decimal(current.mark).eq(next.mark) ||
    normalizeName(current.questionText) !== normalizeName(next.questionText) ||
    current.options.length !== next.options.length ||
    current.options.some((option, index) => {
      const other = next.options[index];
      return (
        other === undefined ||
        normalizeName(option.optionText) !== normalizeName(other.optionText) ||
        option.isCorrect !== other.isCorrect
      );
    })
  );
}

/** The parts of a homework that its submissions lock. */
export type HomeworkLockedFields = {
  classId: number;
  sectionId: number;
  subjectId: number;
  type: HomeworkTypeValue;
  marks: Decimal | string;
  questionIds: readonly number[];
};

/**
 * Whether an edit of a homework with submissions changes its class,
 * section, subject, type, marks or questions (in any order). Date,
 * Submission Date, Description, Document and Status may still change.
 */
export function homeworkLockViolated(
  current: HomeworkLockedFields,
  next: HomeworkLockedFields,
): boolean {
  const currentIds = new Set(current.questionIds);
  return (
    current.classId !== next.classId ||
    current.sectionId !== next.sectionId ||
    current.subjectId !== next.subjectId ||
    current.type !== next.type ||
    !new Prisma.Decimal(current.marks).eq(next.marks) ||
    currentIds.size !== new Set(next.questionIds).size ||
    next.questionIds.some((id) => !currentIds.has(id))
  );
}

// ---------------------------------------------------------------- Guards

/** A subject with homework in a class-section (in one session). */
export type SubjectWithHomework = { subjectId: number; subjectName: string };

/**
 * BR-G3: a homework's subject comes from its class-section's Subject
 * Assign, so an edit or delete of the assign may not take away a subject
 * with homework in that session. Names the first such subject by name:
 * "English has homework in Three (A). Delete it first."; null when none is
 * left behind.
 */
export function homeworkLeftBehind(
  withHomework: readonly SubjectWithHomework[],
  keptSubjectIds: readonly number[],
  classSection: string,
): string | null {
  const [first] = withHomework
    .filter((subject) => !keptSubjectIds.includes(subject.subjectId))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  return first === undefined
    ? null
    : H.subjectHasHomework(first.subjectName, classSection);
}
