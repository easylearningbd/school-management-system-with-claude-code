// The entry pages' Filtering card read from the URL (A-37, A-38): no
// search until a class and section are given; the card's own messages for
// an empty or future date; a class, section or subject the card doesn't
// offer refused like an empty one; an unknown department ignored; and the
// URL Search opens.
import { describe, expect, it } from "vitest";
import {
  parseAttendanceSearch,
  type SearchChoices,
  searchQuery,
} from "@/features/attendance/schemas";

const TODAY = "2026-12-19";
const CHOICES: SearchChoices = {
  classes: [
    { id: 1, sections: [{ id: 10 }, { id: 11 }] },
    { id: 2, sections: [{ id: 20 }] },
  ],
  departments: [{ id: 5 }],
  subjects: { "1-10": [{ id: 7 }] },
};

describe("parseAttendanceSearch (daily)", () => {
  it("runs no search without a class and section, and offers today", () => {
    expect(parseAttendanceSearch("daily", {}, CHOICES, TODAY)).toEqual({
      values: {
        class: "",
        section: "",
        department: "",
        subject: "",
        date: TODAY,
      },
      search: null,
      errors: {},
    });
  });

  it("reads a search, today when the date is missing", () => {
    expect(
      parseAttendanceSearch(
        "daily",
        { class: "1", section: "11", department: "5" },
        CHOICES,
        TODAY,
      ).search,
    ).toEqual({
      classId: 1,
      sectionId: 11,
      departmentId: 5,
      subjectId: null,
      date: TODAY,
    });
  });

  it("refuses a future or impossible date with the card's message", () => {
    for (const [date, message] of [
      ["2026-12-20", "Date can't be in the future"],
      ["2026-02-30", "Enter the date as YYYY-MM-DD"],
    ]) {
      const parsed = parseAttendanceSearch(
        "daily",
        { class: "1", section: "10", date },
        CHOICES,
        TODAY,
      );
      expect(parsed.search).toBeNull();
      expect(parsed.errors).toEqual({ date: message });
      expect(parsed.values.date).toBe(date);
    }
  });

  it("asks for a section when only the class is given", () => {
    const parsed = parseAttendanceSearch(
      "daily",
      { class: "1" },
      CHOICES,
      TODAY,
    );
    expect(parsed.search).toBeNull();
    expect(parsed.errors).toEqual({ section: "Select a section" });
  });

  it("refuses a class or a section the card doesn't offer", () => {
    expect(
      parseAttendanceSearch(
        "daily",
        { class: "3", section: "10" },
        CHOICES,
        TODAY,
      ).errors,
    ).toEqual({ class: "Select a class" });
    const wrongSection = parseAttendanceSearch(
      "daily",
      { class: "2", section: "10" },
      CHOICES,
      TODAY,
    );
    expect(wrongSection.errors).toEqual({ section: "Select a section" });
    expect(wrongSection.values.section).toBe("");
  });

  it("ignores an unknown department: every student is listed", () => {
    const parsed = parseAttendanceSearch(
      "daily",
      { class: "1", section: "10", department: "99" },
      CHOICES,
      TODAY,
    );
    expect(parsed.search?.departmentId).toBeNull();
    expect(parsed.values.department).toBe("");
  });
});

describe("parseAttendanceSearch (subject)", () => {
  it("needs a date and an assigned subject", () => {
    const noDate = parseAttendanceSearch(
      "subject",
      { class: "1", section: "10", subject: "7" },
      CHOICES,
      TODAY,
    );
    expect(noDate.errors).toEqual({ date: "Select a date" });
    expect(
      parseAttendanceSearch(
        "subject",
        { class: "1", section: "11", subject: "7", date: TODAY },
        CHOICES,
        TODAY,
      ).errors,
    ).toEqual({ subject: "Select a subject" });
    expect(
      parseAttendanceSearch(
        "subject",
        { class: "1", section: "10", subject: "7", date: "2026-12-01" },
        CHOICES,
        TODAY,
      ).search,
    ).toEqual({
      classId: 1,
      sectionId: 10,
      departmentId: null,
      subjectId: 7,
      date: "2026-12-01",
    });
  });

  it("has no department and starts with no date", () => {
    const parsed = parseAttendanceSearch(
      "subject",
      { department: "5" },
      CHOICES,
      TODAY,
    );
    expect(parsed.values.department).toBe("");
    expect(parsed.values.date).toBe("");
  });
});

describe("searchQuery", () => {
  it("writes only the kind's own filters", () => {
    const search = {
      classId: 1,
      sectionId: 10,
      departmentId: 5,
      subjectId: 7,
      date: TODAY,
    };
    expect(searchQuery("daily", search)).toBe(
      "class=1&section=10&department=5&date=2026-12-19",
    );
    expect(searchQuery("subject", search)).toBe(
      "class=1&section=10&subject=7&date=2026-12-19",
    );
    expect(searchQuery("daily", { ...search, departmentId: null })).toBe(
      "class=1&section=10&date=2026-12-19",
    );
  });
});
