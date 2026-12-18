// A-24 Marks Register rules (BR-E3): one mark (0 to the part's mark, at most
// 2 decimals, never negative), a row's state (complete, Absent, blank or
// partly filled), the grid's messages, the part and student checks, and the
// entries a grid saves (blank rows skipped, totals computed in Decimal).
import { describe, expect, it } from "vitest";
import {
  checkGrid,
  entriesToSave,
  gridMessage,
  markKey,
  markProblem,
  MARKS_REGISTER_MESSAGES as M,
  obtainedOf,
  obtainedOfLabel,
  parseObtainedMark,
  partsMatch,
  rowState,
  studentLabel,
  studentsMatch,
  type GridPart,
  type GridRowInput,
} from "@/features/examination/marks-register/rules";

const WRITTEN: GridPart = { id: 11, title: "Written", mark: "70" };
const MCQ: GridPart = { id: 12, title: "MCQ", mark: "30" };
const PARTS = [WRITTEN, MCQ];

function row(
  studentId: number,
  written: string,
  mcq: string,
  absent = false,
): GridRowInput {
  return {
    studentId,
    absent,
    marks: [
      { partId: WRITTEN.id, mark: written },
      { partId: MCQ.id, mark: mcq },
    ],
  };
}

describe("one mark (BR-E3)", () => {
  it.each([
    ["0", null],
    ["70", null],
    ["69.99", null],
    ["12.5", null],
    [".5", null],
    ["70.01", "Written can't be more than 70"],
    ["71", "Written can't be more than 70"],
    ["-1", M.markNegative],
    ["-0", M.markNegative],
    ["12.345", M.markDecimals],
    ["abc", M.markRequired],
    ["1e3", M.markRequired],
    ["", null],
  ])("%s → %s", (text, message) => {
    expect(markProblem(text, WRITTEN)).toBe(message);
  });

  it("parses as a Decimal, never a float", () => {
    const mark = parseObtainedMark(" 33.5 ");
    expect(typeof mark).not.toBe("string");
    expect(obtainedOf(["0.1", "0.2"]).toFixed(2)).toBe("0.30");
    expect(obtainedOf(["69.99", "30"]).toFixed(2)).toBe("99.99");
  });

  it("names the part and its mark: 33.50 and 100 as written", () => {
    expect(markProblem("34", { id: 1, title: "MCQ", mark: "33.50" })).toBe(
      "MCQ can't be more than 33.50",
    );
    expect(M.markTooHigh("Written", "100.00")).toBe(
      "Written can't be more than 100",
    );
  });
});

describe("rowState", () => {
  it("complete, Absent, blank or partly filled", () => {
    expect(rowState({ absent: false, marks: ["60", "25"] })).toBe("complete");
    expect(rowState({ absent: false, marks: ["0", "0"] })).toBe("complete");
    expect(rowState({ absent: true, marks: ["", ""] })).toBe("absent");
    // Absent wins over typed marks: they are not saved.
    expect(rowState({ absent: true, marks: ["60", ""] })).toBe("absent");
    expect(rowState({ absent: false, marks: ["", " "] })).toBe("blank");
    expect(rowState({ absent: false, marks: ["60", ""] })).toBe("partial");
  });
});

describe("checkGrid", () => {
  it("finds nothing wrong in complete, Absent and blank rows", () => {
    const check = checkGrid(
      [row(1, "60", "25"), row(2, "", "", true), row(3, "", "")],
      PARTS,
    );
    expect(check).toEqual({ fieldErrors: {}, badRows: 0, entered: 2 });
    expect(gridMessage(check)).toBeNull();
  });

  it("asks for each empty input of a partly filled row", () => {
    const check = checkGrid([row(1, "60", "")], PARTS);
    expect(check.fieldErrors).toEqual({ [markKey(0, 1)]: M.markRequired });
    expect(check.badRows).toBe(1);
  });

  it("names every wrong input and counts the students", () => {
    const check = checkGrid(
      [
        row(1, "71", "25"),
        row(2, "60", "30.5"),
        row(3, "", "10"),
        row(4, "", ""),
      ],
      PARTS,
    );
    expect(check.fieldErrors).toEqual({
      "rows.0.marks.0.mark": "Written can't be more than 70",
      "rows.1.marks.1.mark": "MCQ can't be more than 30",
      "rows.2.marks.0.mark": M.markRequired,
    });
    expect(check.badRows).toBe(3);
    expect(gridMessage(check)).toBe("Fix the marks of 3 students");
    expect(M.fixRows(1)).toBe("Fix the marks of 1 student");
  });

  it("an all-blank grid needs one student", () => {
    const check = checkGrid([row(1, "", ""), row(2, "", "")], PARTS);
    expect(check.entered).toBe(0);
    expect(gridMessage(check)).toBe(M.noneEntered);
  });
});

describe("the grid's ids", () => {
  it("parts must be the assign's, in order", () => {
    expect(partsMatch([row(1, "1", "2")], PARTS)).toBe(true);
    expect(partsMatch([row(1, "1", "2")], [MCQ, WRITTEN])).toBe(false);
    expect(partsMatch([row(1, "1", "2")], [WRITTEN])).toBe(false);
    expect(
      partsMatch(
        [
          {
            studentId: 1,
            absent: false,
            marks: [
              { partId: 99, mark: "1" },
              { partId: 12, mark: "2" },
            ],
          },
        ],
        PARTS,
      ),
    ).toBe(false);
  });

  it("students must be the grid's, each once", () => {
    const allowed = new Set([1, 2]);
    expect(studentsMatch([row(1, "", ""), row(2, "", "")], allowed)).toBe(true);
    expect(studentsMatch([row(3, "", "")], allowed)).toBe(false);
    expect(studentsMatch([row(1, "", ""), row(1, "", "")], allowed)).toBe(
      false,
    );
  });
});

describe("entriesToSave", () => {
  it("skips blank rows, saves Absent as 0 without parts, totals in Decimal", () => {
    expect(
      entriesToSave(
        [
          row(1, "60", "25"),
          row(2, "5", "", true),
          row(3, "", ""),
          row(4, "33.5", "0.25"),
        ],
        PARTS,
      ),
    ).toEqual([
      {
        studentId: 1,
        isAbsent: false,
        obtainedTotal: "85.00",
        parts: [
          { examAssignPartId: 11, mark: "60.00" },
          { examAssignPartId: 12, mark: "25.00" },
        ],
      },
      { studentId: 2, isAbsent: true, obtainedTotal: "0.00", parts: [] },
      {
        studentId: 4,
        isAbsent: false,
        obtainedTotal: "33.75",
        parts: [
          { examAssignPartId: 11, mark: "33.50" },
          { examAssignPartId: 12, mark: "0.25" },
        ],
      },
    ]);
  });
});

describe("labels", () => {
  it("names a student and an obtained total as the designs do", () => {
    expect(
      studentLabel({
        firstName: "Adolfo",
        lastName: "Lawson",
        admissionNo: "2023316",
      }),
    ).toBe("Adolfo Lawson - (2023316)");
    expect(obtainedOfLabel("77.00", "100.00")).toBe("77 / 100");
    expect(obtainedOfLabel("82.5", "100")).toBe("82.50 / 100");
  });
});
