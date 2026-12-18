// S-10 Attendance's Filtering card read from the URL (Student Dashboard/
// Attendance 2.png): Short View of this month by default; the Date narrows
// the Details View only; future months and dates are refused; any other
// parameter (a student id) is ignored. And the PDF's name.
import { describe, expect, it } from "vitest";
import { studentAttendancePdfName } from "@/features/attendance/student-attendance/rules";
import {
  parseStudentSearch,
  studentDefaults,
  studentQuery,
} from "@/features/attendance/student-attendance/schemas";

const TODAY = "2026-12-19";

describe("parseStudentSearch", () => {
  it("starts with Short View of this month, no date", () => {
    expect(parseStudentSearch({}, TODAY)).toEqual({
      values: { view: "short", month: "2026-12", date: "" },
      search: { view: "short", month: "2026-12", date: null },
      errors: {},
    });
    expect(studentDefaults(TODAY)).toEqual({
      view: "short",
      month: "2026-12",
      date: "",
    });
  });

  it("ignores a student id or anything else in the URL", () => {
    expect(
      parseStudentSearch(
        { student: "42", studentId: "7", view: "short" },
        TODAY,
      ).search,
    ).toEqual({ view: "short", month: "2026-12", date: null });
  });

  it("narrows the Details View to the Date; Short View sets it aside", () => {
    expect(
      parseStudentSearch(
        { view: "details", month: "2026-11", date: "2026-12-01" },
        TODAY,
      ).search,
    ).toEqual({ view: "details", month: "2026-11", date: "2026-12-01" });
    expect(
      parseStudentSearch({ view: "short", date: "not a date" }, TODAY).search,
    ).toEqual({ view: "short", month: "2026-12", date: null });
  });

  it("refuses a future month or date, and a bad month", () => {
    expect(parseStudentSearch({ month: "2027-01" }, TODAY).errors).toEqual({
      month: "Month can't be in the future",
    });
    expect(parseStudentSearch({ month: "1/2026" }, TODAY).errors).toEqual({
      month: "Enter the month as YYYY-MM",
    });
    expect(
      parseStudentSearch({ view: "details", date: "2026-12-20" }, TODAY),
    ).toMatchObject({
      search: null,
      errors: { date: "Date can't be in the future" },
    });
  });

  it("treats an unknown view as the default", () => {
    expect(parseStudentSearch({ view: "wide" }, TODAY).search?.view).toBe(
      "short",
    );
  });

  it("writes the URL Search opens, which reads back the same", () => {
    const search = {
      view: "details" as const,
      month: "2026-11",
      date: "2026-11-03",
    };
    expect(studentQuery(search)).toBe(
      "view=details&month=2026-11&date=2026-11-03",
    );
    expect(
      parseStudentSearch(
        Object.fromEntries(new URLSearchParams(studentQuery(search))),
        TODAY,
      ).search,
    ).toEqual(search);
    expect(studentQuery({ ...search, date: null })).toBe(
      "view=details&month=2026-11",
    );
  });
});

describe("studentAttendancePdfName", () => {
  it("names the file after the admission no and month", () => {
    expect(studentAttendancePdfName("2023316", "2026-01")).toBe(
      "attendance-2023316-2026-01.pdf",
    );
    expect(studentAttendancePdfName("ZZAT-MX1-001", "2026-12")).toBe(
      "attendance-zzat-mx1-001-2026-12.pdf",
    );
  });
});
