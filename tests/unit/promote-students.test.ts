// A-34 Promote Students (BR-P9, OQ-37): the pure rules and the schemas the
// page, the list and promoteStudents share.
import { describe, expect, it } from "vitest";
import {
  alreadyEnrolledNote,
  confirmTitle,
  firstPageWithError,
  isSameClassSection,
  nextSessionName,
  parseRollNo,
  placeLabel,
  PROMOTE_MAX_ROWS,
  PROMOTE_MESSAGES as M,
  PROMOTION_RESULT_INFO,
  promotedMessage,
  promotionResultOf,
  promotionSessionLabel,
  repeatedRolls,
  rollField,
  sameClassProblem,
  selectedLabel,
  sessionChoiceLabel,
  sessionInactive,
  studentOfRollField,
  takenRolls,
  targetHint,
} from "@/features/students/promotion/rules";
import {
  parsePromoteSearch,
  promoteFieldErrors,
  promoteSearchQuery,
  promoteSearchSchema,
  promoteStudentsSchema,
  type PromoteSearchChoices,
} from "@/features/students/promotion/schemas";
import { STUDENT_MESSAGES } from "@/features/students/students/rules";

const ONE_A = { classId: 1, sectionId: 10 };
const TWO_B = { classId: 2, sectionId: 20 };

describe("nextSessionName", () => {
  it.each([
    ["2026", "2027"],
    ["2025", "2026"],
    ["1999", "2000"],
  ])("%s → %s", (name, next) => {
    expect(nextSessionName(name)).toBe(next);
  });

  it.each(["2025-26", "26", "20266", "abcd", "", " 2026", "9999"])(
    "is null for %j (not a 4-digit year with one after it)",
    (name) => {
      expect(nextSessionName(name)).toBeNull();
    },
  );
});

describe("the same class and section", () => {
  it("is refused for SAME", () => {
    expect(sameClassProblem("SAME", ONE_A, { ...ONE_A })).toBe(M.sameClass);
    expect(M.sameClass).toBe("Choose a different class or section");
  });

  it("is allowed for NEXT: the student repeats the class", () => {
    expect(sameClassProblem("NEXT", ONE_A, { ...ONE_A })).toBeNull();
  });

  it("another class or another section is fine for SAME", () => {
    expect(sameClassProblem("SAME", ONE_A, TWO_B)).toBeNull();
    expect(
      sameClassProblem("SAME", ONE_A, { classId: 1, sectionId: 11 }),
    ).toBeNull();
    expect(isSameClassSection(ONE_A, { classId: 2, sectionId: 10 })).toBe(
      false,
    );
  });
});

describe("the rolls", () => {
  it("reads a whole number from 1 to 9999", () => {
    expect(parseRollNo("5")).toEqual({ ok: true, rollNo: 5 });
    expect(parseRollNo(" 12 ")).toEqual({ ok: true, rollNo: 12 });
    expect(parseRollNo("9999")).toEqual({ ok: true, rollNo: 9999 });
    expect(parseRollNo("007")).toEqual({ ok: true, rollNo: 7 });
  });

  it("requires one", () => {
    expect(parseRollNo("")).toEqual({
      ok: false,
      error: "Roll No is required",
    });
    expect(parseRollNo("   ")).toEqual({
      ok: false,
      error: M.rollRequired,
    });
  });

  it.each(["0", "10000", "5.5", "-3", "abc", "1e3"])(
    "refuses %j with the student form's range message",
    (text) => {
      expect(parseRollNo(text)).toEqual({
        ok: false,
        error: STUDENT_MESSAGES.rollNoInvalid,
      });
    },
  );

  it("marks every row of a roll entered twice", () => {
    const errors = repeatedRolls([
      { studentId: 1, rollNo: 5 },
      { studentId: 2, rollNo: 6 },
      { studentId: 3, rollNo: 5 },
    ]);
    expect([...errors]).toEqual([
      [1, "Roll No 5 is entered twice"],
      [3, "Roll No 5 is entered twice"],
    ]);
  });

  it("refuses a roll another student has in the target class-section", () => {
    const errors = takenRolls(
      [
        { studentId: 1, rollNo: 5 },
        { studentId: 2, rollNo: 6 },
        { studentId: 3, rollNo: 7 },
      ],
      // Roll 5: student 9, not moving; roll 7: student 2, who moves too.
      new Map([
        [5, 9],
        [7, 2],
      ]),
      { className: "Two", sectionName: "B" },
    );
    expect([...errors]).toEqual([[1, "Roll No 5 is already used in Two (B)"]]);
  });

  it("keys a row's message by its student", () => {
    expect(rollField(42)).toBe("roll.42");
    expect(studentOfRollField("roll.42")).toBe(42);
    expect(studentOfRollField("rows")).toBeNull();
    expect(studentOfRollField("roll.x")).toBeNull();
  });

  it("opens the first page that has a message", () => {
    const ids = Array.from({ length: 25 }, (_, i) => i + 1);
    expect(firstPageWithError(ids, new Map([[23, "x"]]), 10)).toBe(3);
    expect(
      firstPageWithError(
        ids,
        new Map([
          [23, "x"],
          [11, "y"],
        ]),
        10,
      ),
    ).toBe(2);
    expect(firstPageWithError(ids, new Map([[10, "x"]]), 10)).toBe(1);
    expect(firstPageWithError(ids, new Map(), 10)).toBeNull();
  });
});

describe("the result", () => {
  it("is Pass or Fail once every subject is marked, else Pending", () => {
    expect(promotionResultOf({ status: "complete", result: "Pass" })).toBe(
      "PASS",
    );
    expect(promotionResultOf({ status: "complete", result: "Fail" })).toBe(
      "FAIL",
    );
    expect(promotionResultOf({ status: "incomplete", result: null })).toBe(
      "PENDING",
    );
    expect(promotionResultOf({ status: "none", result: null })).toBe("PENDING");
  });

  it("is a green, red or grey badge", () => {
    expect(PROMOTION_RESULT_INFO).toEqual({
      PASS: { label: "Pass", tone: "success" },
      FAIL: { label: "Fail", tone: "danger" },
      PENDING: { label: "Pending", tone: "neutral" },
    });
  });
});

describe("the words", () => {
  it("names the sessions", () => {
    expect(sessionChoiceLabel({ name: "2026", isCurrent: true })).toBe(
      "2026 (Current)",
    );
    expect(sessionChoiceLabel({ name: "2025", isCurrent: false })).toBe("2025");
    expect(sessionInactive("2027")).toBe("Session 2027 is inactive.");
  });

  it("says what each session choice does", () => {
    expect(targetHint("SAME", null)).toBe(
      "Students move to the new class now.",
    );
    expect(targetHint("NEXT", { name: "2027", isCurrent: false })).toBe(
      "Adds their 2027 class. Students see it when 2027 becomes the current session.",
    );
    expect(targetHint("NEXT", { name: "2026", isCurrent: true })).toBe(
      "Adds their 2026 class. 2026 is the current session, so students see it now.",
    );
  });

  it("asks to confirm", () => {
    expect(confirmTitle(12, "One (A)", "Two (B)", null)).toBe(
      "Promote 12 students from One (A) to Two (B)?",
    );
    expect(confirmTitle(12, "One (A)", "Two (B)", "2027")).toBe(
      "Promote 12 students from One (A) to Two (B) in 2027?",
    );
    expect(confirmTitle(1, "One (A)", "One (A)", "2027")).toBe(
      "Promote 1 student from One (A) to One (A) in 2027?",
    );
  });

  it("says what happened", () => {
    expect(promotedMessage(12, "Two (B)")).toBe(
      "12 students promoted to Two (B)",
    );
    expect(promotedMessage(1, "Two (B)")).toBe("1 student promoted to Two (B)");
    expect(alreadyEnrolledNote(3, "2027")).toBe(
      "3 students already have a class in 2027 and aren't listed.",
    );
    expect(alreadyEnrolledNote(1, "2027")).toBe(
      "1 student already has a class in 2027 and isn't listed.",
    );
    expect(selectedLabel(12, 14)).toBe("12 of 14 selected");
  });

  it("writes the history", () => {
    expect(placeLabel("One", "A", 5)).toBe("One (A), Roll 5");
    expect(promotionSessionLabel("2026", "2026")).toBe("2026");
    expect(promotionSessionLabel("2026", "2027")).toBe("2026 → 2027");
  });
});

describe("the Search card's schema", () => {
  const full = {
    class: "1",
    section: "10",
    session: "SAME",
    toClass: "2",
    toSection: "20",
  };

  it("reads a search", () => {
    expect(promoteSearchSchema.parse(full)).toEqual({
      fromClassId: 1,
      fromSectionId: 10,
      target: "SAME",
      toClassId: 2,
      toSectionId: 20,
    });
  });

  it("requires every field", () => {
    const result = promoteSearchSchema.safeParse({
      class: "",
      section: "",
      session: "",
      toClass: "",
      toSection: "",
    });
    expect(result.success).toBe(false);
    expect(result.error && promoteFieldErrors(result.error)).toEqual({
      class: "Select a class",
      section: "Select a section",
      session: "Select a session",
      toClass: "Select a class",
      toSection: "Select a section",
    });
  });

  it("refuses the same class-section for SAME, under Promote Section", () => {
    const result = promoteSearchSchema.safeParse({
      ...full,
      toClass: "1",
      toSection: "10",
    });
    expect(result.error && promoteFieldErrors(result.error)).toEqual({
      toSection: M.sameClass,
    });
  });

  it("allows it for NEXT", () => {
    expect(
      promoteSearchSchema.safeParse({
        ...full,
        session: "NEXT",
        toClass: "1",
        toSection: "10",
      }).success,
    ).toBe(true);
  });

  it("puts the search in the URL", () => {
    const search = promoteSearchSchema.parse(full);
    expect(promoteSearchQuery(search)).toBe(
      "class=1&section=10&session=SAME&toClass=2&toSection=20",
    );
  });
});

describe("parsePromoteSearch (the URL)", () => {
  const choices: PromoteSearchChoices = {
    classes: [
      { id: 1, sections: [{ id: 10 }] },
      { id: 2, sections: [{ id: 20 }] },
    ],
    sessions: [
      { value: "SAME", error: null },
      { value: "NEXT", error: null },
    ],
  };
  const url = {
    class: "1",
    section: "10",
    session: "NEXT",
    toClass: "2",
    toSection: "20",
  };

  it("has no search until something is chosen", () => {
    expect(parsePromoteSearch({}, choices)).toEqual({
      values: {
        class: "",
        section: "",
        session: "",
        toClass: "",
        toSection: "",
      },
      search: null,
      errors: {},
    });
  });

  it("runs a search the card offers", () => {
    expect(parsePromoteSearch(url, choices).search).toEqual({
      fromClassId: 1,
      fromSectionId: 10,
      target: "NEXT",
      toClassId: 2,
      toSectionId: 20,
    });
  });

  it("refuses a class or section the card doesn't offer like an empty one", () => {
    const parsed = parsePromoteSearch(
      { ...url, class: "99", toSection: "10" },
      choices,
    );
    expect(parsed.search).toBeNull();
    expect(parsed.values).toMatchObject({
      class: "",
      section: "",
      toSection: "",
    });
    expect(parsed.errors).toMatchObject({
      class: "Select a class",
      toSection: "Select a section",
    });
  });

  it("refuses NEXT when it isn't offered (no year after the session)", () => {
    const parsed = parsePromoteSearch(url, {
      ...choices,
      sessions: [{ value: "SAME", error: null }],
    });
    expect(parsed.search).toBeNull();
    expect(parsed.errors).toEqual({ session: "Select a session" });
  });

  it("refuses an inactive next session with its message", () => {
    const parsed = parsePromoteSearch(url, {
      ...choices,
      sessions: [
        { value: "SAME", error: null },
        { value: "NEXT", error: sessionInactive("2027") },
      ],
    });
    expect(parsed.search).toBeNull();
    expect(parsed.errors).toEqual({ session: "Session 2027 is inactive." });
  });
});

describe("the promotion's schema", () => {
  const request = {
    sessionId: 1,
    fromClassId: 1,
    fromSectionId: 10,
    target: "SAME",
    toClassId: 2,
    toSectionId: 20,
    rows: [
      { studentId: 7, rollNo: "1" },
      { studentId: 8, rollNo: "2" },
    ],
  };

  it("reads the rolls as numbers", () => {
    expect(promoteStudentsSchema.parse(request).rows).toEqual([
      { studentId: 7, rollNo: 1 },
      { studentId: 8, rollNo: 2 },
    ]);
  });

  it("puts every roll's message under its row at once", () => {
    const result = promoteStudentsSchema.safeParse({
      ...request,
      rows: [
        { studentId: 7, rollNo: "" },
        { studentId: 8, rollNo: "4" },
        { studentId: 9, rollNo: "0" },
        { studentId: 10, rollNo: "4" },
      ],
    });
    expect(result.error && promoteFieldErrors(result.error)).toEqual({
      "roll.7": "Roll No is required",
      "roll.9": STUDENT_MESSAGES.rollNoInvalid,
      "roll.8": "Roll No 4 is entered twice",
      "roll.10": "Roll No 4 is entered twice",
    });
  });

  it("needs a ticked student, and at most 500", () => {
    const none = promoteStudentsSchema.safeParse({ ...request, rows: [] });
    expect(none.error && promoteFieldErrors(none.error)).toEqual({
      rows: M.selectStudents,
    });
    const many = promoteStudentsSchema.safeParse({
      ...request,
      rows: Array.from({ length: PROMOTE_MAX_ROWS + 1 }, (_, i) => ({
        studentId: i + 1,
        rollNo: String(i + 1),
      })),
    });
    expect(many.error && promoteFieldErrors(many.error)).toEqual({
      rows: M.tooMany,
    });
  });

  it("refuses a student sent twice (a hand-made request)", () => {
    const result = promoteStudentsSchema.safeParse({
      ...request,
      rows: [
        { studentId: 7, rollNo: "1" },
        { studentId: 7, rollNo: "2" },
      ],
    });
    expect(result.error && promoteFieldErrors(result.error)).toEqual({
      rows: M.listChanged,
    });
  });

  it("refuses the same class-section for SAME, allows it for NEXT", () => {
    const same = { ...request, toClassId: 1, toSectionId: 10 };
    const result = promoteStudentsSchema.safeParse(same);
    expect(result.error && promoteFieldErrors(result.error)).toEqual({
      toSectionId: M.sameClass,
    });
    expect(
      promoteStudentsSchema.safeParse({ ...same, target: "NEXT" }).success,
    ).toBe(true);
  });

  it("refuses an unknown target and bad ids", () => {
    expect(
      promoteStudentsSchema.safeParse({ ...request, target: "LATER" }).success,
    ).toBe(false);
    expect(
      promoteStudentsSchema.safeParse({ ...request, sessionId: "1" }).success,
    ).toBe(false);
    expect(
      promoteStudentsSchema.safeParse({
        ...request,
        rows: [{ studentId: -1, rollNo: "1" }],
      }).success,
    ).toBe(false);
  });
});
