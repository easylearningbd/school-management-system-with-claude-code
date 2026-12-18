// The Daily Attendance Report's rules and URL (A-39, T-15; OQ-20): its rows
// by roll with "Not taken" where there is no record, the Short View's days
// and percentage, the Roll Number filter, the PDF's name; and the Filtering
// card read from the URL: the defaults, the view's own field checked, the
// other kept or set back, a class or section the card doesn't offer
// refused, and the URL Search opens.
import { describe, expect, it } from "vitest";
import {
  byRoll,
  detailsCounts,
  detailsRows,
  isReportView,
  noStudentWithRoll,
  type ReportRecord,
  type ReportStudent,
  reportPdfName,
  shortRows,
  withRoll,
} from "@/features/attendance/report/rules";
import {
  parseReportSearch,
  reportDefaults,
  reportQuery,
  type ReportChoices,
} from "@/features/attendance/report/schemas";

const TODAY = "2026-12-19";

function student(
  studentId: number,
  rollNo: number | null,
  name = `Student ${studentId}`,
): ReportStudent {
  return { studentId, name, rollNo, admissionNo: `ADM-${studentId}` };
}

describe("the report's rows", () => {
  const students = [
    student(3, 3),
    student(9, null, "Moved Away"),
    student(1, 1),
    student(2, 2),
  ];

  it("sorts by roll, a student with no roll in the class-section last", () => {
    expect([...students].sort(byRoll).map((s) => s.studentId)).toEqual([
      1, 2, 3, 9,
    ]);
    expect(byRoll(student(5, 1, "B"), student(4, 1, "A"))).toBeGreaterThan(0);
  });

  it("Details View: each student's record on the date, or Not taken", () => {
    const records: ReportRecord[] = [
      { studentId: 1, date: TODAY, status: "PRESENT", note: null },
      { studentId: 3, date: TODAY, status: "ABSENT", note: "Fever" },
      { studentId: 9, date: TODAY, status: "LATE", note: null },
    ];
    const rows = detailsRows(students, records);
    expect(rows.map((r) => [r.studentId, r.status, r.note])).toEqual([
      [1, "PRESENT", ""],
      [2, null, ""],
      [3, "ABSENT", "Fever"],
      [9, "LATE", ""],
    ]);
    const counts = detailsCounts(rows);
    expect([
      counts.PRESENT,
      counts.ABSENT,
      counts.LATE,
      counts.HALF_DAY,
    ]).toEqual([1, 1, 1, 0]);
  });

  it("Short View: the month's days and its percentage per student", () => {
    const records: ReportRecord[] = [
      { studentId: 1, date: "2027-02-01", status: "PRESENT", note: null },
      { studentId: 1, date: "2027-02-02", status: "PRESENT", note: null },
      { studentId: 1, date: "2027-02-03", status: "LATE", note: null },
      { studentId: 1, date: "2027-02-04", status: "HALF_DAY", note: null },
      { studentId: 1, date: "2027-02-05", status: "ABSENT", note: null },
      { studentId: 1, date: "2027-02-06", status: "HOLIDAY", note: null },
    ];
    const rows = shortRows([student(1, 1), student(2, 2)], records, "2027-02");
    expect(rows[0]?.days).toHaveLength(28);
    expect(rows[0]?.days.slice(0, 7)).toEqual([
      "PRESENT",
      "PRESENT",
      "LATE",
      "HALF_DAY",
      "ABSENT",
      "HOLIDAY",
      null,
    ]);
    expect(rows[0]?.percent).toBe("70.00%");
    expect(rows[1]?.days.every((day) => day === null)).toBe(true);
    expect(rows[1]?.percent).toBe("—");
  });

  it("keeps only the Roll Number asked for", () => {
    const rows = detailsRows(students, []);
    expect(withRoll(rows, 2).map((r) => r.studentId)).toEqual([2]);
    expect(withRoll(rows, 99)).toEqual([]);
    expect(withRoll(rows, null)).toHaveLength(4);
    expect(noStudentWithRoll(99, "One (A)")).toBe(
      "No student with roll 99 in One (A).",
    );
  });

  it("names the PDF after the class, section and date or month", () => {
    expect(reportPdfName("One", "A", "2026-12-19")).toBe(
      "attendance-report-one-a-2026-12-19.pdf",
    );
    expect(reportPdfName("ZZ Test Class 1", "ZZ A", "2026-12")).toBe(
      "attendance-report-zz-test-class-1-zz-a-2026-12.pdf",
    );
  });

  it("knows its two views", () => {
    expect(isReportView("details")).toBe(true);
    expect(isReportView("short")).toBe(true);
    expect(isReportView("long")).toBe(false);
  });
});

const CHOICES: ReportChoices = {
  classes: [
    { id: 1, sections: [{ id: 10 }, { id: 11 }] },
    { id: 2, sections: [{ id: 20 }] },
  ],
};

describe("parseReportSearch", () => {
  it("starts with Details View, this month and today, and runs no report", () => {
    expect(parseReportSearch({}, CHOICES, TODAY)).toEqual({
      values: reportDefaults(TODAY),
      search: null,
      errors: {},
    });
    expect(reportDefaults(TODAY)).toEqual({
      view: "details",
      class: "",
      section: "",
      month: "2026-12",
      date: TODAY,
      roll: "",
    });
  });

  it("reads a Details View report", () => {
    const parsed = parseReportSearch(
      {
        view: "details",
        class: "1",
        section: "10",
        date: "2026-12-01",
        roll: "2",
      },
      CHOICES,
      TODAY,
    );
    expect(parsed.errors).toEqual({});
    expect(parsed.search).toEqual({
      view: "details",
      classId: 1,
      sectionId: 10,
      month: "2026-12",
      date: "2026-12-01",
      roll: 2,
    });
  });

  it("reads a Short View report; a bad date it doesn't use goes back to today", () => {
    const parsed = parseReportSearch(
      {
        view: "short",
        class: "1",
        section: "11",
        month: "2026-11",
        date: "soon",
      },
      CHOICES,
      TODAY,
    );
    expect(parsed.search).toEqual({
      view: "short",
      classId: 1,
      sectionId: 11,
      month: "2026-11",
      date: TODAY,
      roll: null,
    });
    expect(parsed.values.date).toBe(TODAY);
  });

  it("checks only the view's own field", () => {
    expect(
      parseReportSearch(
        { view: "details", class: "1", section: "10", month: "2027-05" },
        CHOICES,
        TODAY,
      ).search?.month,
    ).toBe("2026-12");
    expect(
      parseReportSearch(
        { view: "short", class: "1", section: "10", month: "2027-01" },
        CHOICES,
        TODAY,
      ).errors,
    ).toEqual({ month: "Month can't be in the future" });
    expect(
      parseReportSearch(
        { view: "short", class: "1", section: "10", month: "12/2026" },
        CHOICES,
        TODAY,
      ).errors,
    ).toEqual({ month: "Enter the month as YYYY-MM" });
  });

  it("refuses a future date, a bad roll and a missing section together", () => {
    expect(
      parseReportSearch(
        { class: "1", date: "2026-12-20", roll: "0" },
        CHOICES,
        TODAY,
      ).errors,
    ).toEqual({
      section: "Select a section",
      date: "Date can't be in the future",
      roll: "Roll Number must be a whole number from 1 to 9999",
    });
  });

  it("treats an unknown view as Details View", () => {
    expect(
      parseReportSearch(
        { view: "wide", class: "1", section: "10" },
        CHOICES,
        TODAY,
      ).search?.view,
    ).toBe("details");
  });

  it("refuses a class or section the card doesn't offer", () => {
    expect(
      parseReportSearch({ class: "3", section: "10" }, CHOICES, TODAY),
    ).toMatchObject({
      values: { class: "", section: "" },
      search: null,
      errors: { class: "Select a class" },
    });
    expect(
      parseReportSearch({ class: "2", section: "10" }, CHOICES, TODAY),
    ).toMatchObject({
      values: { class: "2", section: "" },
      search: null,
      errors: { section: "Select a section" },
    });
  });

  it("writes the URL Search opens, which reads back the same", () => {
    const search = {
      view: "short" as const,
      classId: 1,
      sectionId: 10,
      month: "2026-11",
      date: TODAY,
      roll: 4,
    };
    const query = reportQuery(search);
    expect(query).toBe(
      "view=short&class=1&section=10&month=2026-11&date=2026-12-19&roll=4",
    );
    expect(
      parseReportSearch(
        Object.fromEntries(new URLSearchParams(query)),
        CHOICES,
        TODAY,
      ).search,
    ).toEqual(search);
    expect(reportQuery({ ...search, roll: null })).not.toContain("roll");
  });
});
