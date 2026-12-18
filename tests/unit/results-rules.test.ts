// BR-E4/BR-E5 (OQ-16 defaults): buildMarksheet against a fixed grade table.
// A subject's grade is the active band holding floor(%) (79.5 → the 70–79
// band); exactly the pass mark passes; a failed or Absent subject is F with
// point 0.00 and makes the Result Fail with GPA 0.00; GPA is the average
// point rounded half-up to 2 decimals and capped at the top point; a
// percentage outside every band has grade "-"; the status is none,
// incomplete or complete. Decimal throughout.
import { describe, expect, it } from "vitest";
import {
  buildMarksheet,
  marksheetPdfName,
  marksheetText,
  obtainedLabel,
  percentageLabel,
  pointLabel,
  totalLabel,
  type ScaleBand,
  type SubjectMarks,
} from "@/features/examination/results/rules";

// The seeded scale (PRD §4.3 A-19).
const GRADES: ScaleBand[] = [
  { name: "A+", point: "5.00", percentFrom: 80, percentUpto: 100 },
  { name: "A", point: "4.50", percentFrom: 70, percentUpto: 79 },
  { name: "A-", point: "4.00", percentFrom: 60, percentUpto: 69 },
  { name: "B", point: "3.00", percentFrom: 50, percentUpto: 59 },
  { name: "C", point: "2.00", percentFrom: 40, percentUpto: 49 },
  { name: "D", point: "1.00", percentFrom: 33, percentUpto: 39 },
  { name: "F", point: "0.00", percentFrom: 0, percentUpto: 32 },
];

let code = 0;
function subject(
  entry: SubjectMarks["entry"],
  full: string = "100",
): SubjectMarks {
  code += 1;
  return {
    code: `S${code}`,
    name: `Subject ${code}`,
    type: "THEORY",
    full,
    entry,
  };
}
const got = (obtained: string, full?: string) =>
  subject({ absent: false, obtained }, full);
const absent = () => subject({ absent: true });
const notEntered = () => subject(null);

/** The first row; the test fails if there is none. */
function first<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("no row");
  return row;
}

function sheet(subjects: SubjectMarks[], passMark: string | number = 33) {
  return buildMarksheet({ subjects, grades: GRADES, passMark });
}

describe("one subject (BR-E4)", () => {
  it("79.5% is in the 70–79 band", () => {
    const [row] = sheet([got("79.5")]).rows;
    expect(row?.percent?.toFixed(2)).toBe("79.50");
    expect(row?.grade).toBe("A");
    expect(pointLabel(row?.point ?? null)).toBe("4.50");
  });

  it("uses the percentage, not the mark: 39 of 50 is 78%", () => {
    const [row] = sheet([got("39", "50")]).rows;
    expect(row?.grade).toBe("A");
  });

  it("exactly the pass mark passes; just under fails as F 0.00", () => {
    const [pass, fail] = sheet([got("33"), got("32.99")]).rows;
    expect(pass?.passed).toBe(true);
    expect(pass?.grade).toBe("D");
    expect(fail?.passed).toBe(false);
    expect(fail?.grade).toBe("F");
    expect(fail?.point?.toFixed(2)).toBe("0.00");
  });

  it("compares a decimal pass mark exactly", () => {
    // 1/3 of 100 is 33.333…: passes 33.33, fails 33.34.
    expect(sheet([got("1", "3")], "33.33").rows[0]?.passed).toBe(true);
    expect(sheet([got("1", "3")], "33.34").rows[0]?.passed).toBe(false);
  });

  it("a failed subject is F even when a band would give it another grade", () => {
    // Pass mark 50: 45% is in C (40–49) but fails.
    const [row] = sheet([got("45")], 50).rows;
    expect(row?.grade).toBe("F");
    expect(row?.point?.toFixed(2)).toBe("0.00");
  });

  it("Absent is F, point 0.00, failed", () => {
    const [row] = sheet([absent()]).rows;
    expect(row?.obtained).toBe("Absent");
    expect(row?.grade).toBe("F");
    expect(row?.passed).toBe(false);
    expect(obtainedLabel(first(sheet([absent()]).rows))).toBe("Absent");
  });

  it("no band for a passed percentage: grade -, point 0.00", () => {
    const gappy = GRADES.filter((band) => band.name !== "A");
    const marks = buildMarksheet({
      subjects: [got("75")],
      grades: gappy,
      passMark: 33,
    });
    expect(marks.rows[0]?.grade).toBe("-");
    expect(marks.rows[0]?.point?.toFixed(2)).toBe("0.00");
  });

  it("a subject not entered has no mark, grade or point", () => {
    const [row] = sheet([notEntered(), got("50")]).rows;
    expect(row?.obtained).toBeNull();
    expect(row?.grade).toBeNull();
    expect(row?.passed).toBeNull();
    expect(obtainedLabel(first(sheet([notEntered()]).rows))).toBe("-");
  });
});

describe("the result (BR-E5)", () => {
  it("complete and passed: totals, percentage, GPA, Pass", () => {
    const { summary } = sheet([
      got("82.5"),
      got("90"),
      got("75"),
      got("80"),
      got("85"),
    ]);
    expect(summary.status).toBe("complete");
    expect(totalLabel(summary)).toBe("412.50 / 500");
    expect(percentageLabel(summary.percentage)).toBe("82.50%");
    // A+ A+ A A+ A+: (5 + 5 + 4.5 + 5 + 5) / 5 = 4.90
    expect(summary.gpa?.toFixed(2)).toBe("4.90");
    expect(summary.result).toBe("Pass");
  });

  it("one failed subject: Fail and GPA 0.00", () => {
    const { summary } = sheet([got("90"), got("20")]);
    expect(summary.result).toBe("Fail");
    expect(summary.gpa?.toFixed(2)).toBe("0.00");
  });

  it("Absent in one subject: Fail and GPA 0.00; it counts 0 in the total", () => {
    const { summary } = sheet([got("90"), absent()]);
    expect(summary.result).toBe("Fail");
    expect(summary.gpa?.toFixed(2)).toBe("0.00");
    expect(totalLabel(summary)).toBe("90 / 200");
  });

  it("GPA rounds half-up to 2 decimals", () => {
    // A+ A B A-: (5 + 4.5 + 3 + 4) / 4 = 4.125 → 4.13 (not 4.12)
    const { summary } = sheet([got("80"), got("70"), got("50"), got("60")]);
    expect(summary.gpa?.toFixed(2)).toBe("4.13");
    // A A- A-: 12.5 / 3 = 4.1666… → 4.17
    expect(
      sheet([got("70"), got("60"), got("60")]).summary.gpa?.toFixed(2),
    ).toBe("4.17");
  });

  it("GPA is capped at the highest active point", () => {
    expect(sheet([got("100"), got("80")]).summary.gpa?.toFixed(2)).toBe("5.00");
    const lowCap = buildMarksheet({
      subjects: [got("90")],
      grades: [
        { name: "A+", point: "4.00", percentFrom: 80, percentUpto: 100 },
      ],
      passMark: 33,
    });
    expect(lowCap.summary.gpa?.toFixed(2)).toBe("4.00");
  });

  it("none, incomplete, complete", () => {
    expect(sheet([notEntered(), notEntered()]).summary).toMatchObject({
      status: "none",
      percentage: null,
      gpa: null,
      result: null,
    });
    expect(sheet([]).summary.status).toBe("none");
    const partial = sheet([got("77"), notEntered()]).summary;
    expect(partial).toMatchObject({
      status: "incomplete",
      gpa: null,
      result: null,
    });
    // Totals cover the entered subjects only.
    expect(totalLabel(partial)).toBe("77 / 100");
    expect(percentageLabel(partial.percentage)).toBe("77.00%");
    expect(sheet([got("77"), absent()]).summary.status).toBe("complete");
  });
});

describe("as text (S-09, the Result tab)", () => {
  it("shows each subject's mark, grade and point", () => {
    const text = marksheetText(
      sheet([got("77"), absent(), got("45.5", "50"), notEntered()]),
    );
    expect(
      text.lines.map((l) => [
        l.type,
        l.full,
        l.obtained,
        l.mark,
        l.absent,
        l.grade,
        l.point,
      ]),
    ).toEqual([
      ["Theory", "100", "77", "77 / 100", false, "A", "4.50"],
      ["Theory", "100", "Absent", "Absent", true, "F", "0.00"],
      ["Theory", "50", "45.50", "45.50 / 50", false, "A+", "5.00"],
      ["Theory", "100", "-", "-", false, "-", "-"],
    ]);
    expect(text).toMatchObject({
      status: "incomplete",
      total: "122.50 / 250",
      gpa: "-",
      result: "Incomplete",
    });
  });

  it("gives the result once complete, and '-' with nothing entered", () => {
    expect(marksheetText(sheet([got("82.5")]))).toMatchObject({
      status: "complete",
      percentage: "82.50%",
      gpa: "5.00",
      result: "Pass",
    });
    expect(marksheetText(sheet([notEntered()]))).toMatchObject({
      status: "none",
      percentage: "-",
      gpa: "-",
      result: "-",
    });
  });

  it("names the PDF by the exam type and the admission number", () => {
    expect(marksheetPdfName("Final Exam", "2023/316")).toBe(
      "marksheet-final-exam-2023-316.pdf",
    );
  });
});
