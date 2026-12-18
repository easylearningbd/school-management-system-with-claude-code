// The Submissions page's rules: an evaluated mark is blank (not marked) or
// 0 to its maximum with at most 2 decimals, with the brief's messages; a
// Save sends only the changed rows; a quiz form must show the submission's
// hand-marked questions, in order.
import { describe, expect, it } from "vitest";
import {
  evaluationMarkProblem,
  sameMark,
  SUBMISSION_MESSAGES as M,
  toEvaluationMark,
  unmarkedCount,
} from "@/features/homework/submissions/rules";
import {
  answerMarksSchema,
  documentMarksSchema,
} from "@/features/homework/submissions/schemas";

const AT = "2026-12-18T10:00:00.000Z";

describe("evaluationMarkProblem", () => {
  it("takes blank and 0 to the maximum, with 2 decimals", () => {
    for (const text of ["", "0", "66", "99.5", "100", "100.00", " 12.25 "]) {
      expect(evaluationMarkProblem(text, "100")).toBeNull();
    }
  });

  it("says why a mark is refused, in the brief's words", () => {
    expect(evaluationMarkProblem("100.01", "100")).toBe(
      "Marks can't be more than 100",
    );
    expect(evaluationMarkProblem("13", "12.50")).toBe(
      "Marks can't be more than 12.50",
    );
    expect(evaluationMarkProblem("-1", "100")).toBe("Marks can't be negative");
    expect(evaluationMarkProblem("1.234", "100")).toBe(
      "Marks can have at most 2 decimals",
    );
    expect(evaluationMarkProblem("abc", "100")).toBe(M.markInvalid);
  });
});

describe("toEvaluationMark, sameMark, unmarkedCount", () => {
  it("turns blank into not marked", () => {
    expect(toEvaluationMark("")).toBeNull();
    expect(toEvaluationMark("66.5")?.toFixed(2)).toBe("66.50");
  });

  it("compares a typed mark with the saved one by value", () => {
    expect(sameMark("66", "66")).toBe(true);
    expect(sameMark("66.00", "66")).toBe(true);
    expect(sameMark("", null)).toBe(true);
    expect(sameMark("", "66")).toBe(false);
    expect(sameMark("5", null)).toBe(false);
    expect(sameMark("65.99", "66")).toBe(false);
  });

  it("counts the answers no one has marked", () => {
    expect(unmarkedCount([{ mark: "2" }, { mark: null }, { mark: null }])).toBe(
      2,
    );
    expect(M.pending(2)).toBe("Pending (2 to mark)");
    expect(M.submittedOf(12, 30)).toBe("12 / 30");
  });
});

describe("documentMarksSchema", () => {
  it("checks every row's mark against the homework's marks", () => {
    const result = documentMarksSchema("100").safeParse({
      rows: [
        { submissionId: 1, updatedAt: AT, mark: "66" },
        { submissionId: 2, updatedAt: AT, mark: "101" },
        { submissionId: 3, updatedAt: AT, mark: "" },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["rows", 1, "mark"],
        message: "Marks can't be more than 100",
      }),
    ]);
  });

  it("refuses the same submission twice", () => {
    const row = { submissionId: 1, updatedAt: AT, mark: "5" };
    expect(
      documentMarksSchema("100").safeParse({ rows: [row, row] }).success,
    ).toBe(false);
  });
});

describe("answerMarksSchema", () => {
  const hand = [
    { id: 4, mark: "5" },
    { id: 5, mark: "5" },
  ];

  it("checks each hand mark against its question's mark", () => {
    const result = answerMarksSchema(hand).safeParse({
      updatedAt: AT,
      marks: [
        { questionId: 4, mark: "4" },
        { questionId: 5, mark: "6" },
      ],
    });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["marks", 1, "mark"],
        message: "Marks can't be more than 5",
      }),
    ]);
    expect(
      answerMarksSchema(hand).safeParse({
        updatedAt: AT,
        marks: [
          { questionId: 4, mark: "4" },
          { questionId: 5, mark: "" },
        ],
      }).success,
    ).toBe(true);
  });

  it("refuses a form that shows other questions (an outdated copy)", () => {
    for (const marks of [
      [{ questionId: 4, mark: "4" }],
      [
        { questionId: 5, mark: "4" },
        { questionId: 4, mark: "4" },
      ],
      [
        { questionId: 1, mark: "2" },
        { questionId: 5, mark: "4" },
      ],
    ]) {
      const result = answerMarksSchema(hand).safeParse({
        updatedAt: AT,
        marks,
      });
      expect(result.error?.issues.map((issue) => issue.path)).toContainEqual([
        "root",
      ]);
    }
  });
});
