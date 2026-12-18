// Homework rules (OQ-10, OQ-11, BR-H1-H3): question checks for every type,
// auto-marking, totals, the deadline in school time, and the two locks.
import { describe, expect, it } from "vitest";
import {
  autoMark,
  evaluatedTotal,
  homeworkLockViolated,
  homeworkMarksMessage,
  isOpen,
  markLabel,
  optionsToStore,
  QUESTION_MESSAGES as Q,
  questionAnswerProblems,
  questionLockViolated,
  questionMarkMessage,
  questionTextMessage,
  quizMarks,
  submissionDateMessage,
  type HomeworkLockedFields,
  type MarkableQuestion,
  type QuestionAnswerInput,
  type QuestionContent,
} from "@/features/homework/rules";
import { todayAtSchool } from "@/lib/format";

const messages = (input: QuestionAnswerInput) =>
  questionAnswerProblems(input).map((p) => [p.path.join("."), p.message]);

describe("question checks", () => {
  it("Single Choice: Total Option, every option, exactly one correct", () => {
    const ok: QuestionAnswerInput = {
      type: "SINGLE_CHOICE",
      optionCount: 3,
      options: ["Math", "English", "Science"],
      correct: [1],
    };
    expect(messages(ok)).toEqual([]);
    expect(messages({ ...ok, optionCount: null, options: [] })).toEqual([
      ["optionCount", Q.optionCountRequired],
    ]);
    expect(messages({ ...ok, optionCount: 7 })).toEqual([
      ["optionCount", Q.optionCountRequired],
    ]);
    // The options must match Total Option.
    expect(messages({ ...ok, optionCount: 4 })).toEqual([
      ["optionCount", Q.optionCountRequired],
    ]);
    expect(messages({ ...ok, options: ["Math", "  ", "Science"] })).toEqual([
      ["options.1", "Option 2 is required"],
    ]);
    expect(
      messages({ ...ok, options: ["Math", "x".repeat(256), "Science"] }),
    ).toEqual([["options.1", "Option 2 must be 255 characters or less"]]);
    expect(messages({ ...ok, correct: [] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
    expect(messages({ ...ok, correct: [0, 1] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
    // An answer that points past the options counts as none.
    expect(messages({ ...ok, correct: [3] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
  });

  it("options must differ, ignoring case and spaces; the later one gets the message", () => {
    expect(
      messages({
        type: "SINGLE_CHOICE",
        optionCount: 3,
        options: ["Water  is life", "Air", " water is LIFE "],
        correct: [0],
      }),
    ).toEqual([["options.2", Q.optionRepeated]]);
  });

  it("Multiple Choice: at least one correct answer", () => {
    const ok: QuestionAnswerInput = {
      type: "MULTIPLE_CHOICE",
      optionCount: 4,
      options: ["Rice", "Fish", "Bread", "Fruit"],
      correct: [0, 2],
    };
    expect(messages(ok)).toEqual([]);
    expect(messages({ ...ok, correct: [0, 1, 2, 3] })).toEqual([]);
    expect(messages({ ...ok, correct: [] })).toEqual([
      ["correct", Q.answersRequired],
    ]);
    // The same option twice is not two answers.
    expect(messages({ ...ok, correct: [1, 1] })).toEqual([
      ["correct", Q.answersRequired],
    ]);
  });

  it("True / False: the options True and False, one correct", () => {
    const ok: QuestionAnswerInput = {
      type: "TRUE_FALSE",
      optionCount: null,
      options: ["True", "False"],
      correct: [0],
    };
    expect(messages(ok)).toEqual([]);
    expect(messages({ ...ok, correct: [1] })).toEqual([]);
    expect(messages({ ...ok, correct: [] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
    expect(messages({ ...ok, correct: [0, 1] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
    expect(messages({ ...ok, options: ["Yes", "No"] })).toEqual([
      ["correct", Q.answerRequired],
    ]);
  });

  it.each(["DESCRIPTIVE", "FILE_SUBMISSION"] as const)(
    "%s: no options and no answer",
    (type) => {
      const none: QuestionAnswerInput = {
        type,
        optionCount: null,
        options: [],
        correct: [],
      };
      expect(messages(none)).toEqual([]);
      expect(messages({ ...none, options: ["a", "b"] })).toEqual([
        ["type", Q.noOptions],
      ]);
      expect(messages({ ...none, correct: [0] })).toEqual([
        ["type", Q.noOptions],
      ]);
    },
  );

  it("question text: 1 to 1000 characters once trimmed", () => {
    expect(questionTextMessage("   ")).toBe(Q.questionRequired);
    expect(questionTextMessage("What is your favorite subject?")).toBeNull();
    expect(questionTextMessage("x".repeat(1000))).toBeNull();
    expect(questionTextMessage("x".repeat(1001))).toBe(Q.questionTooLong);
  });

  it("marks: greater than 0, at most 2 decimals, at most 1000", () => {
    expect(questionMarkMessage("2")).toBeNull();
    expect(questionMarkMessage("12.50")).toBeNull();
    expect(questionMarkMessage("0")).toBe(Q.markInvalid);
    expect(questionMarkMessage("-1")).toBe(Q.markInvalid);
    expect(questionMarkMessage("abc")).toBe(Q.markInvalid);
    expect(questionMarkMessage("1.234")).toBe(Q.markDecimals);
    expect(questionMarkMessage("1000")).toBeNull();
    expect(questionMarkMessage("1000.01")).toBe(Q.markTooHigh);
    expect(homeworkMarksMessage("100")).toBeNull();
    expect(homeworkMarksMessage("")).toBe(
      "Marks must be a number greater than 0",
    );
    expect(homeworkMarksMessage("1001")).toBe("Marks can't be more than 1000");
  });

  it("stores the typed options trimmed, True / False as fixed, none for the others", () => {
    expect(
      optionsToStore({
        type: "MULTIPLE_CHOICE",
        optionCount: 3,
        options: ["  Rice ", "Fish   and chips", "Bread"],
        correct: [0, 2],
      }),
    ).toEqual([
      { optionText: "Rice", isCorrect: true, sortOrder: 1 },
      { optionText: "Fish and chips", isCorrect: false, sortOrder: 2 },
      { optionText: "Bread", isCorrect: true, sortOrder: 3 },
    ]);
    expect(
      optionsToStore({
        type: "TRUE_FALSE",
        optionCount: null,
        options: ["True", "False"],
        correct: [1],
      }),
    ).toEqual([
      { optionText: "True", isCorrect: false, sortOrder: 1 },
      { optionText: "False", isCorrect: true, sortOrder: 2 },
    ]);
    expect(
      optionsToStore({
        type: "DESCRIPTIVE",
        optionCount: null,
        options: [],
        correct: [],
      }),
    ).toEqual([]);
  });
});

describe("autoMark", () => {
  const single: MarkableQuestion = {
    type: "SINGLE_CHOICE",
    mark: "2",
    options: [
      { id: 11, isCorrect: false },
      { id: 12, isCorrect: true },
      { id: 13, isCorrect: false },
    ],
  };
  const multiple: MarkableQuestion = {
    type: "MULTIPLE_CHOICE",
    mark: "2.5",
    options: [
      { id: 21, isCorrect: true },
      { id: 22, isCorrect: false },
      { id: 23, isCorrect: true },
    ],
  };
  const trueFalse: MarkableQuestion = {
    type: "TRUE_FALSE",
    mark: "1",
    options: [
      { id: 31, isCorrect: true },
      { id: 32, isCorrect: false },
    ],
  };
  const label = (mark: ReturnType<typeof autoMark>) =>
    mark === null ? null : markLabel(mark);

  it("Single Choice and True / False: the correct option gets the full mark", () => {
    expect(label(autoMark(single, [12]))).toBe("2");
    expect(label(autoMark(single, [11]))).toBe("0");
    expect(label(autoMark(trueFalse, [31]))).toBe("1");
    expect(label(autoMark(trueFalse, [32]))).toBe("0");
  });

  it("Multiple Choice: exactly the correct set, in any order; partly right is 0", () => {
    expect(label(autoMark(multiple, [23, 21]))).toBe("2.50");
    expect(label(autoMark(multiple, [21]))).toBe("0");
    expect(label(autoMark(multiple, [21, 22, 23]))).toBe("0");
    expect(label(autoMark(multiple, [21, 21, 23]))).toBe("0");
  });

  it("an empty answer, or an option of another question, is 0", () => {
    expect(label(autoMark(single, []))).toBe("0");
    expect(label(autoMark(multiple, []))).toBe("0");
    expect(label(autoMark(single, [12, 11]))).toBe("0");
    expect(label(autoMark(single, [99]))).toBe("0");
  });

  it("Descriptive and File Submission are marked by hand: null", () => {
    for (const type of ["DESCRIPTIVE", "FILE_SUBMISSION"] as const) {
      expect(autoMark({ type, mark: "5", options: [] }, [])).toBeNull();
    }
  });
});

describe("totals", () => {
  it("quizMarks adds the marks exactly (2 + 2 + 1 + 5 + 5 = 15)", () => {
    expect(
      markLabel(
        quizMarks([
          { mark: "2" },
          { mark: "2" },
          { mark: "1" },
          { mark: "5" },
          { mark: "5" },
        ]),
      ),
    ).toBe("15");
    expect(markLabel(quizMarks([{ mark: "0.1" }, { mark: "0.2" }]))).toBe(
      "0.30",
    );
  });

  it("evaluatedTotal is null until every answer is marked", () => {
    expect(evaluatedTotal([{ mark: "2" }, { mark: null }])).toBeNull();
    const total = evaluatedTotal([
      { mark: "2" },
      { mark: "0" },
      { mark: "4.5" },
    ]);
    expect(total === null ? null : markLabel(total)).toBe("6.50");
  });
});

describe("the deadline", () => {
  it("is open until the end of the Submission Date in school time", () => {
    // Asia/Dhaka is UTC+6: 17:59 UTC is 23:59 there, 18:00 UTC the next day.
    const lastMinute = todayAtSchool(new Date("2026-12-15T17:59:00Z"));
    const nextDay = todayAtSchool(new Date("2026-12-15T18:00:00Z"));
    expect(lastMinute).toBe("2026-12-15");
    expect(nextDay).toBe("2026-12-16");
    expect(isOpen("2026-12-15", lastMinute)).toBe(true);
    expect(isOpen("2026-12-15", nextDay)).toBe(false);
    expect(isOpen("2026-12-15", "2026-12-01")).toBe(true);
  });

  it("refuses a Submission Date before the Date (BR-H2)", () => {
    expect(submissionDateMessage("2026-12-08", "2026-12-07")).toBe(
      "Submission Date can't be before Date",
    );
    expect(submissionDateMessage("2026-12-08", "2026-12-08")).toBeNull();
    expect(submissionDateMessage("2026-12-08", "2026-12-15")).toBeNull();
  });
});

describe("the locks", () => {
  const question: QuestionContent = {
    type: "SINGLE_CHOICE",
    questionGroupId: 4,
    mark: "2",
    questionText: "What is your favorite subject?",
    options: [
      { optionText: "Math", isCorrect: true },
      { optionText: "English", isCorrect: false },
    ],
  };

  it("a used question: nothing but the status may change", () => {
    expect(questionLockViolated(question, { ...question })).toBe(false);
    // As saved: spaces and "2.00" are the same.
    expect(
      questionLockViolated(question, {
        ...question,
        mark: "2.00",
        questionText: "  What is  your favorite subject? ",
      }),
    ).toBe(false);
    for (const next of [
      { ...question, type: "MULTIPLE_CHOICE" as const },
      { ...question, questionGroupId: 5 },
      { ...question, mark: "3" },
      { ...question, questionText: "Another?" },
      { ...question, options: question.options.slice(0, 1) },
      {
        ...question,
        options: [
          { optionText: "Math", isCorrect: false },
          { optionText: "English", isCorrect: true },
        ],
      },
      {
        ...question,
        options: [
          { optionText: "Maths", isCorrect: true },
          { optionText: "English", isCorrect: false },
        ],
      },
    ]) {
      expect(questionLockViolated(question, next)).toBe(true);
    }
  });

  const homework: HomeworkLockedFields = {
    classId: 1,
    sectionId: 2,
    subjectId: 3,
    type: "QUIZ",
    marks: "15",
    questionIds: [7, 8, 9],
  };

  it("a homework with submissions: class, section, subject, type, marks and questions stay", () => {
    expect(homeworkLockViolated(homework, { ...homework })).toBe(false);
    expect(
      homeworkLockViolated(homework, {
        ...homework,
        marks: "15.00",
        questionIds: [9, 7, 8],
      }),
    ).toBe(false);
    for (const next of [
      { ...homework, classId: 9 },
      { ...homework, sectionId: 9 },
      { ...homework, subjectId: 9 },
      { ...homework, type: "DOCUMENTS" as const },
      { ...homework, marks: "16" },
      { ...homework, questionIds: [7, 8] },
      { ...homework, questionIds: [7, 8, 10] },
      { ...homework, questionIds: [7, 8, 9, 10] },
    ]) {
      expect(homeworkLockViolated(homework, next)).toBe(true);
    }
  });
});
