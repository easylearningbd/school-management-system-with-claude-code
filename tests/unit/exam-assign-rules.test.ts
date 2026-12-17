// A-21/A-22 Exam Assign rules (BR-E2, OQ-15): the combinations a save makes,
// the subjects every chosen section has, the mark rows (titles once per
// subject ignoring case and spaces, marks > 0 with at most 2 decimals, a
// total of at most 1000, all in Decimal), the save's problems, the duplicate
// banner and the list's filters.
import { describe, expect, it } from "vitest";
import {
  assignLabel,
  cardFieldErrors,
  combinations,
  commonSubjects,
  duplicateLabels,
  EXAM_ASSIGN_MESSAGES as M,
  examAssignProblems,
  markLabel,
  markMessage,
  parseExamAssignFilter,
  totalOf,
  withKnownChoices,
  type ExamAssignChoices,
  type ExamAssignFacts,
} from "@/features/examination/exam-assign/rules";
import {
  examAssignFieldErrors,
  examAssignPartsSchema,
  examAssignSchema,
} from "@/features/examination/exam-assign/schemas";

describe("combinations", () => {
  it("makes every exam type x section x subject, types first", () => {
    const made = combinations([1, 2], [10, 20], [7, 8]);
    expect(made).toHaveLength(8);
    expect(made.slice(0, 3)).toEqual([
      { examTypeId: 1, sectionId: 10, subjectId: 7 },
      { examTypeId: 1, sectionId: 10, subjectId: 8 },
      { examTypeId: 1, sectionId: 20, subjectId: 7 },
    ]);
    expect(made.at(-1)).toEqual({ examTypeId: 2, sectionId: 20, subjectId: 8 });
  });

  it("makes none when any list is empty", () => {
    expect(combinations([], [1], [1])).toEqual([]);
    expect(combinations([1], [], [1])).toEqual([]);
    expect(combinations([1], [1], [])).toEqual([]);
  });
});

describe("commonSubjects", () => {
  const sub = (id: number) => ({ id, label: `Sub ${id}` });

  it("keeps the subjects every section has, in the first list's order", () => {
    expect(
      commonSubjects([
        [sub(3), sub(1), sub(2)],
        [sub(1), sub(2)],
      ]).map((s) => s.id),
    ).toEqual([1, 2]);
    expect(commonSubjects([[sub(1), sub(2), sub(3)]]).map((s) => s.id)).toEqual(
      [1, 2, 3],
    );
  });

  it("finds none with no sections, or a section with no subjects", () => {
    expect(commonSubjects([])).toEqual([]);
    expect(commonSubjects([[sub(1)], []])).toEqual([]);
  });
});

describe("marks", () => {
  it("refuses 0, negatives and text, and more than 2 decimals", () => {
    for (const text of ["0", "0.00", "-1", "", "abc", "1e3", ".5", "1,5"]) {
      expect(markMessage(text), text).toBe(M.markInvalid);
    }
    expect(markMessage("12.345")).toBe(M.markDecimals);
    for (const text of ["70", "33.5", "0.01", " 66.50 ", "1000"]) {
      expect(markMessage(text), text).toBeNull();
    }
  });

  it("adds in Decimal: 33.5 + 66.5 = 100.00 exactly, and 0.1 + 0.2 = 0.30", () => {
    expect(totalOf(["33.5", "66.5"]).toFixed(2)).toBe("100.00");
    expect(totalOf(["0.1", "0.2"]).toFixed(2)).toBe("0.30");
    // A mark with its own problem is left out of the total.
    expect(totalOf(["70", "abc", "30"]).toFixed(2)).toBe("100.00");
  });

  it("shows a whole total without decimals", () => {
    expect(markLabel("100.00")).toBe("100");
    expect(markLabel("33.50")).toBe("33.50");
    expect(markLabel(totalOf(["0.1", "0.2"]))).toBe("0.30");
  });
});

describe("cardFieldErrors", () => {
  it('finds "Written" and " written " to be the same title, on the later row', () => {
    expect(
      cardFieldErrors(
        "subjects.1",
        [
          { title: "Written", mark: "70" },
          { title: "MCQ", mark: "10" },
          { title: " written ", mark: "20" },
        ],
        "English",
      ),
    ).toEqual({
      "subjects.1.parts.2.title": "Each title can be used once in English",
    });
  });

  it("refuses a total over 1000, under the card's rows", () => {
    expect(
      cardFieldErrors(
        "",
        [
          { title: "Written", mark: "600" },
          { title: "MCQ", mark: "400.01" },
        ],
        "Math",
      ),
    ).toEqual({ parts: "Total Mark can't be more than 1000" });
    expect(
      cardFieldErrors("", [{ title: "Written", mark: "1000" }], "Math"),
    ).toEqual({});
  });
});

describe("examAssignSchema", () => {
  const VALID = {
    examTypeIds: [1, "2"],
    classId: "3",
    sectionIds: [4],
    subjects: [
      {
        subjectId: 5,
        parts: [
          { title: "  Written  ", mark: "70" },
          { title: "MCQ", mark: "30.5" },
        ],
      },
    ],
  };

  it("parses the choices and marks: titles tidied, marks as 70.00", () => {
    const parsed = examAssignSchema().parse(VALID);
    expect(parsed).toEqual({
      examTypeIds: [1, 2],
      classId: 3,
      sectionIds: [4],
      subjects: [
        {
          subjectId: 5,
          parts: [
            { title: "Written", mark: "70.00" },
            { title: "MCQ", mark: "30.50" },
          ],
        },
      ],
    });
    // The parsed values parse again to themselves (the form sends them).
    expect(examAssignSchema().parse(parsed)).toEqual(parsed);
  });

  it("says what is missing", () => {
    const result = examAssignSchema().safeParse({
      examTypeIds: [],
      classId: "",
      sectionIds: [],
      subjects: [],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(examAssignFieldErrors(result.error)).toEqual({
      examTypeIds: "Select at least one exam type",
      classId: "Select a class",
      sectionIds: "Select at least one section",
      subjects: "Select at least one subject",
    });
  });

  it("checks each card's rows, and with names their titles and total", () => {
    const input = {
      ...VALID,
      subjects: [
        { subjectId: 5, parts: [] },
        {
          subjectId: 6,
          parts: [
            { title: "", mark: "0" },
            { title: "x".repeat(51), mark: "12.345" },
            { title: "Written", mark: "600" },
            { title: "WRITTEN", mark: "abc" },
            { title: "Oral", mark: "400.01" },
          ],
        },
      ],
    };
    const result = examAssignSchema((id) =>
      id === 6 ? "English" : "?",
    ).safeParse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(examAssignFieldErrors(result.error)).toEqual({
      "subjects.0.parts": "Add at least one mark row",
      "subjects.1.parts.0.title": "Title is required",
      "subjects.1.parts.0.mark": "Marks must be a number greater than 0",
      "subjects.1.parts.1.title": "Title must be 50 characters or less",
      "subjects.1.parts.1.mark": "Marks can have at most 2 decimals",
      "subjects.1.parts.3.title": "Each title can be used once in English",
      "subjects.1.parts.3.mark": "Marks must be a number greater than 0",
      "subjects.1.parts": "Total Mark can't be more than 1000",
    });
  });

  it("refuses a subject twice and more than 10 rows", () => {
    const twice = examAssignSchema().safeParse({
      ...VALID,
      subjects: [VALID.subjects[0], VALID.subjects[0]],
    });
    expect(twice.success).toBe(false);
    const rows = Array.from({ length: 11 }, (_, i) => ({
      title: `Part ${i}`,
      mark: "1",
    }));
    const many = examAssignPartsSchema().safeParse({ parts: rows });
    expect(many.success).toBe(false);
    if (many.success) return;
    expect(examAssignFieldErrors(many.error)).toEqual({
      parts: "A subject can have at most 10 mark rows",
    });
  });

  it("checks the Edit page's rows with the subject's name", () => {
    const result = examAssignPartsSchema("Physics").safeParse({
      parts: [
        { title: "Written", mark: "70" },
        { title: "written", mark: "30" },
      ],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(examAssignFieldErrors(result.error)).toEqual({
      "parts.1.title": "Each title can be used once in Physics",
    });
  });
});

describe("examAssignProblems", () => {
  const facts = (over: Partial<ExamAssignFacts> = {}): ExamAssignFacts => ({
    examTypes: [
      { id: 1, name: "ZZ Test Exam 1", status: "ACTIVE" },
      { id: 2, name: "ZZ Test Exam 2", status: "ACTIVE" },
    ],
    schoolClass: {
      name: "ZZ Test Class 1",
      status: "ACTIVE",
      setupStatus: "ACTIVE",
      linkedSectionIds: [10, 20],
    },
    sections: [
      { id: 10, name: "ZZ A", status: "ACTIVE" },
      { id: 20, name: "ZZ B", status: "ACTIVE" },
    ],
    assignedSubjectIds: new Map([
      [10, [1, 2, 3]],
      [20, [1, 2]],
    ]),
    subjects: [
      { id: 1, name: "ZZ Sub 1", status: "ACTIVE" },
      { id: 2, name: "ZZ Sub 2", status: "ACTIVE" },
      { id: 3, name: "ZZ Sub 3", status: "ACTIVE" },
    ],
    ...over,
  });
  const choices = (
    over: Partial<ExamAssignChoices> = {},
  ): ExamAssignChoices => ({
    examTypeIds: [1, 2],
    classId: 1,
    sectionIds: [10, 20],
    subjects: [{ subjectId: 1, parts: [{ title: "Written", mark: "100.00" }] }],
    ...over,
  });

  it("has none for active choices in every section's Subject Assign", () => {
    expect(examAssignProblems(choices(), facts())).toBeNull();
  });

  it("refuses an inactive exam type, a closed class and an unlinked section", () => {
    expect(
      examAssignProblems(
        choices({ sectionIds: [10, 30] }),
        facts({
          examTypes: [{ id: 1, name: "ZZ Test Exam 1", status: "INACTIVE" }],
          schoolClass: {
            name: "ZZ Test Class 1",
            status: "ACTIVE",
            setupStatus: "INACTIVE",
            linkedSectionIds: [10, 20],
          },
        }),
      ),
    ).toMatchObject({
      examTypeIds: M.typeGone,
      classId: M.classGone,
      sectionIds: M.sectionGone,
    });
  });

  it("refuses a subject missing from one section's assign, naming that section", () => {
    expect(
      examAssignProblems(
        choices({
          subjects: [
            { subjectId: 1, parts: [{ title: "Written", mark: "100.00" }] },
            { subjectId: 3, parts: [{ title: "Written", mark: "100.00" }] },
          ],
        }),
        facts(),
      ),
    ).toEqual({
      "subjects.1.subjectId":
        "ZZ Sub 3 is not in the Subject Assign of ZZ Test Class 1 (ZZ B).",
    });
  });

  it("refuses a section without an active Subject Assign, and an inactive subject", () => {
    expect(
      examAssignProblems(
        choices(),
        facts({
          assignedSubjectIds: new Map([[10, [1]]]),
          subjects: [{ id: 1, name: "ZZ Sub 1", status: "INACTIVE" }],
        }),
      ),
    ).toEqual({
      "subjects.0.subjectId":
        "ZZ Sub 1 is not in the Subject Assign of ZZ Test Class 1 (ZZ B).",
    });
  });

  it("checks each card's titles and total with the subject's name", () => {
    expect(
      examAssignProblems(
        choices({
          subjects: [
            {
              subjectId: 2,
              parts: [
                { title: "Written", mark: "700.00" },
                { title: "written", mark: "400.00" },
              ],
            },
          ],
        }),
        facts(),
      ),
    ).toEqual({
      "subjects.0.parts.1.title": "Each title can be used once in ZZ Sub 2",
      "subjects.0.parts": "Total Mark can't be more than 1000",
    });
  });
});

describe("duplicateLabels", () => {
  it("names every existing combination in the order it would be made", () => {
    const wanted = combinations([1, 2], [10], [5]);
    const labels = duplicateLabels(
      wanted,
      [
        { examTypeId: 2, sectionId: 10, subjectId: 5 },
        { examTypeId: 1, sectionId: 10, subjectId: 5 },
        { examTypeId: 1, sectionId: 99, subjectId: 5 },
      ],
      {
        className: "One",
        examTypeName: (id) => (id === 1 ? "Final Exam" : "Mid Term Exam"),
        sectionName: () => "A",
        subjectName: () => "English",
      },
    );
    expect(labels).toEqual([
      "Final Exam · One (A) · English",
      "Mid Term Exam · One (A) · English",
    ]);
    expect(M.duplicates(labels)).toBe(
      "Already assigned, so nothing was saved: Final Exam · One (A) · English; Mid Term Exam · One (A) · English.",
    );
  });

  it("names an assign for the delete dialog, and counts the toast", () => {
    expect(
      M.confirmDelete(
        assignLabel({
          examTypeName: "Final Exam",
          className: "One",
          sectionName: "A",
          subjectName: "English",
        }),
      ),
    ).toBe("Delete Final Exam · One (A) · English?");
    expect(M.created(8)).toBe("8 exam assigns created successfully");
    expect(M.created(1)).toBe("1 exam assign created successfully");
    expect(M.willCreate(8)).toBe("Creates 8 exam assigns");
  });
});

describe("parseExamAssignFilter", () => {
  it("reads the filters and the keyword's words; odd values are ignored", () => {
    expect(
      parseExamAssignFilter({
        class: "3",
        section: "4",
        type: "x",
        subject: ["7", "8"],
        q: "  final   one english  ",
      }),
    ).toEqual({
      classId: 3,
      sectionId: 4,
      examTypeId: null,
      subjectId: 7,
      words: ["final", "one", "english"],
    });
  });

  it("reads a section only with a class", () => {
    expect(parseExamAssignFilter({ section: "4" }).sectionId).toBeNull();
  });

  it("ignores an id the selects don't offer, and a section of another class", () => {
    const choices = {
      classes: [
        { id: 1, sections: [{ id: 10 }, { id: 20 }] },
        { id: 2, sections: [{ id: 30 }] },
      ],
      examTypes: [{ id: 5 }],
      subjects: [{ id: 7 }],
    };
    const filter = (over: object) => ({
      classId: null,
      sectionId: null,
      examTypeId: null,
      subjectId: null,
      words: ["one"],
      ...over,
    });
    expect(
      withKnownChoices(
        filter({ classId: 1, sectionId: 20, examTypeId: 5, subjectId: 7 }),
        choices,
      ),
    ).toEqual(
      filter({ classId: 1, sectionId: 20, examTypeId: 5, subjectId: 7 }),
    );
    expect(
      withKnownChoices(
        filter({ classId: 1, sectionId: 30, examTypeId: 6, subjectId: 8 }),
        choices,
      ),
    ).toEqual(filter({ classId: 1 }));
    expect(
      withKnownChoices(filter({ classId: 9, sectionId: 10 }), choices),
    ).toEqual(filter({}));
  });
});
