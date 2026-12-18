import { describe, expect, it } from "vitest";
import { QUESTION_MESSAGES as Q } from "@/features/homework/rules";
import {
  type QuestionInput,
  questionSchema,
} from "@/features/homework/questions/schemas";

// A-30 Question Create: the schema the form and the actions share.

const BASE = {
  questionGroupId: "3",
  status: "ACTIVE",
  mark: "2",
  questionText: "  What is 2 + 2?  ",
  optionCount: "",
  options: [],
  correct: [],
} satisfies Omit<QuestionInput, "type">;

/** The first message of each field, as the form shows it. */
function messages(input: QuestionInput): Record<string, string> {
  const result = questionSchema.safeParse(input);
  if (result.success) return {};
  const found: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    found[key] ??= issue.message;
  }
  return found;
}

describe("questionSchema", () => {
  it("names every required field of an empty form", () => {
    expect(
      messages({
        type: "",
        questionGroupId: "",
        status: "ACTIVE",
        mark: "",
        questionText: "",
        optionCount: "",
        options: [],
        correct: [],
      }),
    ).toMatchObject({
      type: Q.typeRequired,
      questionGroupId: Q.groupRequired,
      mark: Q.markInvalid,
      questionText: Q.questionRequired,
    });
  });

  it("saves a single choice question as typed, trimmed, mark as 2.00", () => {
    const result = questionSchema.parse({
      ...BASE,
      type: "SINGLE_CHOICE",
      optionCount: "4",
      options: ["3", " 4 ", "5", "22"],
      correct: [1],
    });
    expect(result).toMatchObject({
      type: "SINGLE_CHOICE",
      questionGroupId: 3,
      mark: "2.00",
      questionText: "What is 2 + 2?",
      optionCount: 4,
      options: ["3", " 4 ", "5", "22"],
      correct: [1],
    });
  });

  it("accepts its own output again (the form sends parsed values)", () => {
    const once = questionSchema.parse({
      ...BASE,
      type: "MULTIPLE_CHOICE",
      optionCount: "3",
      options: ["Red", "Blue", "Green"],
      correct: [0, 2],
    });
    expect(questionSchema.parse(once)).toEqual(once);
  });

  it("names an empty option and a repeated one", () => {
    expect(
      messages({
        ...BASE,
        type: "SINGLE_CHOICE",
        optionCount: "3",
        options: ["Dhaka", "", "dhaka"],
        correct: [0],
      }),
    ).toEqual({
      "options.1": Q.optionRequired(2),
      "options.2": Q.optionRepeated,
    });
  });

  it("asks for Total Option on a choice question without one", () => {
    expect(
      messages({ ...BASE, type: "MULTIPLE_CHOICE", correct: [0] }),
    ).toEqual({ optionCount: Q.optionCountRequired });
  });

  it("asks for the answer of a single and a multiple choice question", () => {
    const options = { optionCount: "2", options: ["Yes", "No"] };
    expect(messages({ ...BASE, ...options, type: "SINGLE_CHOICE" })).toEqual({
      correct: Q.answerRequired,
    });
    expect(
      messages({ ...BASE, ...options, type: "SINGLE_CHOICE", correct: [0, 1] }),
    ).toEqual({ correct: Q.answerRequired });
    expect(messages({ ...BASE, ...options, type: "MULTIPLE_CHOICE" })).toEqual({
      correct: Q.answersRequired,
    });
    // An answer that points past the options.
    expect(
      messages({ ...BASE, ...options, type: "MULTIPLE_CHOICE", correct: [2] }),
    ).toEqual({ correct: Q.answersRequired });
  });

  it("gives True / False its fixed options and needs one answer", () => {
    const result = questionSchema.parse({
      ...BASE,
      type: "TRUE_FALSE",
      optionCount: "4",
      options: ["Yes", "No"],
      correct: [1],
    });
    expect(result).toMatchObject({
      optionCount: null,
      options: ["True", "False"],
      correct: [1],
    });
    expect(messages({ ...BASE, type: "TRUE_FALSE" })).toEqual({
      correct: Q.answerRequired,
    });
  });

  it("keeps no answer for Descriptive and File Submission", () => {
    for (const type of ["DESCRIPTIVE", "FILE_SUBMISSION"] as const) {
      expect(
        questionSchema.parse({ ...BASE, type, optionCount: "3" }),
      ).toMatchObject({ type, optionCount: null, options: [], correct: [] });
      expect(
        messages({ ...BASE, type, options: ["a", "b"], correct: [0] }),
      ).toEqual({ type: Q.noOptions });
    }
  });

  it("checks the mark: above 0, 2 decimals, at most 1000", () => {
    const question = { ...BASE, type: "DESCRIPTIVE" } as const;
    expect(messages({ ...question, mark: "0" })).toEqual({
      mark: Q.markInvalid,
    });
    expect(messages({ ...question, mark: "abc" })).toEqual({
      mark: Q.markInvalid,
    });
    expect(messages({ ...question, mark: "1.234" })).toEqual({
      mark: Q.markDecimals,
    });
    expect(messages({ ...question, mark: "1000.01" })).toEqual({
      mark: Q.markTooHigh,
    });
    expect(questionSchema.parse({ ...question, mark: "12.5" }).mark).toBe(
      "12.50",
    );
    expect(questionSchema.parse({ ...question, mark: 5 }).mark).toBe("5.00");
  });

  it("refuses an unknown question type and a question over 1000 characters", () => {
    expect(messages({ ...BASE, type: "ESSAY" })).toEqual({
      type: Q.typeRequired,
    });
    expect(
      messages({
        ...BASE,
        type: "DESCRIPTIVE",
        questionText: "a".repeat(1001),
      }),
    ).toEqual({ questionText: Q.questionTooLong });
  });
});

describe("questionSchema on one submit", () => {
  it("shows the answer card's problems with the other fields' ones", () => {
    expect(
      messages({
        ...BASE,
        questionGroupId: "",
        mark: "",
        type: "SINGLE_CHOICE",
        optionCount: "2",
        options: ["Yes", ""],
      }),
    ).toEqual({
      questionGroupId: Q.groupRequired,
      mark: Q.markInvalid,
      "options.1": Q.optionRequired(2),
      correct: Q.answerRequired,
    });
  });
});
