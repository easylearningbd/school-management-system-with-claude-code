// S-02 My Subjects, the pure parts: the code order (numbers inside codes
// compared as numbers), the numbering, the type labels and the badge tone.
import { describe, expect, it } from "vitest";
import {
  compareSubjectCodes,
  studentSubjectRows,
  typeTone,
  type AssignedSubject,
} from "@/features/academic/student-subjects/rules";

const item = (
  code: string,
  type: "THEORY" | "PRACTICAL" = "THEORY",
  name = `Subject ${code}`,
): AssignedSubject => ({
  subject: { name, code, type },
  teacher: { name: `Teacher of ${code}`, email: `t${code}@school.test` },
});

describe("compareSubjectCodes", () => {
  it.each([
    ["102", "1000"],
    ["ZZ9", "ZZ10"],
    ["ZZ101", "ZZ102"],
    ["eng-2", "ENG-10"],
  ])("puts %s before %s", (a, b) => {
    expect(compareSubjectCodes(a, b)).toBeLessThan(0);
    expect(compareSubjectCodes(b, a)).toBeGreaterThan(0);
  });

  it("ignores case", () => {
    expect(compareSubjectCodes("zz101", "ZZ101")).toBe(0);
  });
});

describe("studentSubjectRows", () => {
  it("sorts by code, numbers from 1 and labels the type", () => {
    expect(
      studentSubjectRows([
        item("1000"),
        item("ZZ102", "THEORY", "ZZ Sub 1"),
        item("ZZ101", "PRACTICAL", "ZZ Sub 2"),
        item("102"),
      ]),
    ).toEqual([
      {
        sl: 1,
        name: "Subject 102",
        code: "102",
        typeLabel: "Theory",
        teacherName: "Teacher of 102",
        teacherEmail: "t102@school.test",
      },
      expect.objectContaining({ sl: 2, code: "1000" }),
      expect.objectContaining({
        sl: 3,
        name: "ZZ Sub 2",
        code: "ZZ101",
        typeLabel: "Practical",
      }),
      expect.objectContaining({
        sl: 4,
        name: "ZZ Sub 1",
        code: "ZZ102",
        typeLabel: "Theory",
      }),
    ]);
  });

  it("is empty for no subjects, and leaves its input alone", () => {
    expect(studentSubjectRows([])).toEqual([]);
    const input = [item("2"), item("1")];
    studentSubjectRows(input);
    expect(input.map((i) => i.subject.code)).toEqual(["2", "1"]);
  });
});

describe("typeTone", () => {
  it("is green for Practical and grey for Theory", () => {
    expect(typeTone("Practical")).toBe("success");
    expect(typeTone("Theory")).toBe("neutral");
  });
});
