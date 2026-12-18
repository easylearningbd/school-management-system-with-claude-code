// S-06 Student Homework: the pure rules and the submit form's schema. The
// row's state (open, closed, submitted); each question type's answer
// (unanswered, an option that isn't the question's, too long); the answers
// stored and auto-marked (right, wrong, a partly right Multiple Choice = 0,
// a descriptive left for a teacher); correct answers only after the
// Submission Date; and the schema, in the browser's and the server's form.
import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/browser";
import {
  answerProblem,
  answersToStore,
  type MarkedQuestion,
  showsCorrectAnswers,
  STUDENT_HOMEWORK_MESSAGES as M,
  submissionState,
} from "@/features/homework/student-homework/rules";
import {
  SUBMISSION_SHAPE,
  submissionInputFrom,
  submissionSchema,
  toSubmissionFormData,
} from "@/features/homework/student-homework/schemas";

const D = (value: string) => new Prisma.Decimal(value);

// One question of each type, marks 2/2/1/5/5 (the brief's ZZ Group).
const SINGLE: MarkedQuestion = {
  id: 1,
  type: "SINGLE_CHOICE",
  mark: D("2"),
  optionIds: [11, 12, 13],
  options: [
    { id: 11, isCorrect: false },
    { id: 12, isCorrect: true },
    { id: 13, isCorrect: false },
  ],
};
const MULTIPLE: MarkedQuestion = {
  id: 2,
  type: "MULTIPLE_CHOICE",
  mark: D("2"),
  optionIds: [21, 22, 23],
  options: [
    { id: 21, isCorrect: true },
    { id: 22, isCorrect: true },
    { id: 23, isCorrect: false },
  ],
};
const TRUE_FALSE: MarkedQuestion = {
  id: 3,
  type: "TRUE_FALSE",
  mark: D("1"),
  optionIds: [31, 32],
  options: [
    { id: 31, isCorrect: true },
    { id: 32, isCorrect: false },
  ],
};
const DESCRIPTIVE: MarkedQuestion = {
  id: 4,
  type: "DESCRIPTIVE",
  mark: D("5"),
  optionIds: [],
  options: [],
};
const FILE: MarkedQuestion = {
  id: 5,
  type: "FILE_SUBMISSION",
  mark: D("5"),
  optionIds: [],
  options: [],
};

const none = { optionIds: [], text: "", hasFile: false };

function pdf(bytes = 1024, name = "answer.pdf"): File {
  const body = new Uint8Array(bytes);
  body.set(new TextEncoder().encode("%PDF-1.4\n"));
  return new File([body], name, { type: "application/pdf" });
}

describe("submissionState", () => {
  it("submitted first, then open or closed", () => {
    expect(submissionState(true, false)).toBe("SUBMITTED");
    expect(submissionState(true, true)).toBe("SUBMITTED");
    expect(submissionState(false, true)).toBe("OPEN");
    expect(submissionState(false, false)).toBe("CLOSED");
  });
});

describe("showsCorrectAnswers", () => {
  it("not on the last day, only from the day after (school time)", () => {
    expect(showsCorrectAnswers("2026-12-15", "2026-12-14")).toBe(false);
    expect(showsCorrectAnswers("2026-12-15", "2026-12-15")).toBe(false);
    expect(showsCorrectAnswers("2026-12-15", "2026-12-16")).toBe(true);
  });
});

describe("answerProblem", () => {
  it("every type needs an answer", () => {
    expect(answerProblem(SINGLE, none)).toEqual({
      part: "optionIds",
      message: M.answerEvery,
    });
    expect(answerProblem(MULTIPLE, none)?.part).toBe("optionIds");
    expect(answerProblem(TRUE_FALSE, none)?.part).toBe("optionIds");
    expect(answerProblem(DESCRIPTIVE, { ...none, text: "   " })).toEqual({
      part: "text",
      message: M.answerEvery,
    });
    expect(answerProblem(FILE, none)).toEqual({
      part: "file",
      message: M.answerEvery,
    });
  });

  it("accepts a right kind of answer for each type", () => {
    expect(answerProblem(SINGLE, { ...none, optionIds: [11] })).toBeNull();
    expect(
      answerProblem(MULTIPLE, { ...none, optionIds: [21, 23] }),
    ).toBeNull();
    expect(answerProblem(TRUE_FALSE, { ...none, optionIds: [32] })).toBeNull();
    expect(
      answerProblem(DESCRIPTIVE, { ...none, text: "Because." }),
    ).toBeNull();
    expect(answerProblem(FILE, { ...none, hasFile: true })).toBeNull();
  });

  it("a single choice takes one option, and only the question's own", () => {
    const changed = { part: "optionIds", message: M.changed };
    expect(answerProblem(SINGLE, { ...none, optionIds: [11, 12] })).toEqual(
      changed,
    );
    expect(answerProblem(TRUE_FALSE, { ...none, optionIds: [11] })).toEqual(
      changed,
    );
    expect(answerProblem(MULTIPLE, { ...none, optionIds: [21, 21] })).toEqual(
      changed,
    );
  });

  it("a descriptive answer is at most 5000 characters once trimmed", () => {
    expect(
      answerProblem(DESCRIPTIVE, { ...none, text: ` ${"a".repeat(5000)} ` }),
    ).toBeNull();
    expect(
      answerProblem(DESCRIPTIVE, { ...none, text: "a".repeat(5001) }),
    ).toEqual({ part: "text", message: M.answerTooLong });
  });
});

describe("answersToStore", () => {
  const all = [SINGLE, MULTIPLE, TRUE_FALSE, DESCRIPTIVE, FILE];

  it("marks choice answers now and leaves the others for a teacher", () => {
    const stored = answersToStore(all, [
      { questionId: 1, ...none, optionIds: [12] },
      { questionId: 2, ...none, optionIds: [21] },
      { questionId: 3, ...none, optionIds: [31] },
      { questionId: 4, ...none, text: "  My answer  " },
      { questionId: 5, ...none, hasFile: true },
    ]);
    expect(stored?.answers.map((a) => a.mark?.toString() ?? null)).toEqual([
      "2", // right
      "0", // a partly right Multiple Choice
      "1",
      null,
      null,
    ]);
    expect(stored?.answers[3]).toMatchObject({
      answerText: "My answer",
      optionIds: [],
      fileIndex: null,
    });
    expect(stored?.answers[4]).toMatchObject({
      answerText: null,
      fileIndex: 0,
    });
    // Not evaluated until the descriptive and file answers are marked.
    expect(stored?.evaluatedMark).toBeNull();
  });

  it("a quiz of choice questions is evaluated at once", () => {
    const stored = answersToStore(
      [SINGLE, MULTIPLE, TRUE_FALSE],
      [
        { questionId: 1, ...none, optionIds: [11] }, // wrong
        { questionId: 2, ...none, optionIds: [22, 21] }, // exactly right
        { questionId: 3, ...none, optionIds: [31] },
      ],
    );
    expect(stored?.answers.map((a) => a.mark?.toString())).toEqual([
      "0",
      "2",
      "1",
    ]);
    expect(stored?.evaluatedMark?.toString()).toBe("3");
  });

  it("nothing when an answer is missing, out of order or wrong", () => {
    const answers = [
      { questionId: 1, ...none, optionIds: [12] },
      { questionId: 3, ...none, optionIds: [31] },
    ];
    expect(answersToStore([SINGLE, TRUE_FALSE], answers)).not.toBeNull();
    expect(answersToStore([TRUE_FALSE, SINGLE], answers)).toBeNull();
    expect(answersToStore([SINGLE], answers)).toBeNull();
    expect(
      answersToStore([SINGLE], [{ questionId: 1, ...none, optionIds: [31] }]),
    ).toBeNull();
  });
});

describe("submissionSchema", () => {
  const questions = [SINGLE, MULTIPLE, TRUE_FALSE, DESCRIPTIVE, FILE];
  const blank = questions.map((question) => ({
    questionId: question.id,
    optionIds: [],
    text: "",
  }));

  it("a Documents homework needs its file, checked by content", async () => {
    const schema = submissionSchema("DOCUMENTS", []);
    const missing = await schema.safeParseAsync({ answers: [] });
    expect(missing.error?.issues).toEqual([
      expect.objectContaining({ path: ["file"], message: M.fileRequired }),
    ]);
    const fake = new File([new Uint8Array(64)], "virus.pdf");
    const refused = await schema.safeParseAsync({ file: fake, answers: [] });
    expect(refused.error?.issues[0]?.path).toEqual(["file"]);
    const ok = await schema.safeParseAsync({ file: pdf(), answers: [] });
    expect(ok.success).toBe(true);
  });

  it("a quiz shows every unanswered question at once", async () => {
    const result = await submissionSchema("QUIZ", questions).safeParseAsync({
      answers: blank,
    });
    expect(
      result.error?.issues.map((issue) => [
        issue.path.join("."),
        issue.message,
      ]),
    ).toEqual([
      ["answers.0.optionIds", M.answerEvery],
      ["answers.1.optionIds", M.answerEvery],
      ["answers.2.optionIds", M.answerEvery],
      ["answers.3.text", M.answerEvery],
      ["answers.4.file", M.answerEvery],
    ]);
  });

  it("accepts a full quiz; the files together are at most 20 MB", async () => {
    const answers = [
      { questionId: 1, optionIds: ["12"], text: "" },
      { questionId: 2, optionIds: ["21", "22"], text: "" },
      { questionId: 3, optionIds: ["32"], text: "" },
      { questionId: 4, optionIds: [], text: "Because." },
      { questionId: 5, optionIds: [], text: "", file: pdf() },
    ];
    const schema = submissionSchema("QUIZ", questions);
    const ok = await schema.safeParseAsync({ answers });
    expect(ok.data?.answers[1]?.optionIds).toEqual([21, 22]);

    const files = [1, 2, 3, 4, 5].map((id) => ({
      ...FILE,
      id,
    }));
    const big = await submissionSchema("QUIZ", files).safeParseAsync({
      answers: files.map((question) => ({
        questionId: question.id,
        optionIds: [],
        text: "",
        file: pdf(4.5 * 1024 * 1024),
      })),
    });
    expect(big.error?.issues).toEqual([
      expect.objectContaining({ path: ["root"], message: M.filesTooLarge }),
    ]);
  });

  it("travels as FormData; the server reads only its own questions", async () => {
    const values = {
      file: undefined,
      answers: [
        { questionId: 1, optionIds: [12], text: "", file: undefined },
        { questionId: 4, optionIds: [], text: "Because.", file: undefined },
      ],
    };
    const data = toSubmissionFormData(values, {
      type: "QUIZ",
      questionIds: [1, 4],
    });
    // An answer to a question the homework doesn't have, and parts its
    // questions' types don't take.
    data.append("q99-text", "extra");
    data.append("q1-text", "not a choice");
    data.append("q4-file", pdf());
    data.append("q4-option", "12");
    expect(data.get(SUBMISSION_SHAPE.type)).toBe("QUIZ");
    expect(data.getAll(SUBMISSION_SHAPE.questionIds)).toEqual(["1", "4"]);
    const input = submissionInputFrom(data, "QUIZ", [SINGLE, DESCRIPTIVE]);
    expect(input).toEqual({
      answers: [
        { questionId: 1, optionIds: ["12"], text: "" },
        { questionId: 4, optionIds: [], text: "Because." },
      ],
    });
    const parsed = await submissionSchema("QUIZ", [
      SINGLE,
      DESCRIPTIVE,
    ]).safeParseAsync(input);
    expect(parsed.success).toBe(true);
  });
});
