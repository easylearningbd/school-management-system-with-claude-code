// The attendance rules (PRD §7.5, OQ-21, OQ-22): counting statuses, the
// percentage (P + L + 0.5 × F over the days that count, Holiday and Leave
// left out, rounded half up to 2 decimals), a row's starting radio and its
// Leave radio (BR-T5), the days of a month and the future-date check.
import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_STATUSES,
  attendancePercent,
  attendedDays,
  countByStatus,
  countedDays,
  daysInMonth,
  ENTRY_STATUSES,
  formatMonth,
  isEntryStatus,
  isFutureDate,
  isMonth,
  LEGEND_STATUSES,
  monthBounds,
  monthOf,
  offersLeave,
  ROW_STATUSES,
  STATUS_INFO,
  startingStatus,
  statusByDay,
  type AttendanceStatus,
} from "@/features/attendance/rules";

function records(
  spec: Partial<Record<AttendanceStatus, number>>,
): { status: AttendanceStatus }[] {
  return Object.entries(spec).flatMap(([status, n]) =>
    Array.from({ length: n ?? 0 }, () => ({
      status: status as AttendanceStatus,
    })),
  );
}

describe("countByStatus", () => {
  it("counts each status, and 0 for the others", () => {
    expect(countByStatus(records({ PRESENT: 2, LATE: 1, HOLIDAY: 1 }))).toEqual(
      {
        PRESENT: 2,
        LATE: 1,
        ABSENT: 0,
        HALF_DAY: 0,
        HOLIDAY: 1,
        LEAVE: 0,
      },
    );
  });

  it("gives all zeros for no records", () => {
    expect(Object.values(countByStatus([]))).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("attendancePercent", () => {
  it("P2 L1 F1 A1 H1 → 70.00% (Holiday not counted)", () => {
    const counts = countByStatus(
      records({ PRESENT: 2, LATE: 1, HALF_DAY: 1, ABSENT: 1, HOLIDAY: 1 }),
    );
    expect(attendancePercent(counts)).toBe("70.00%");
    expect(countedDays(counts)).toBe(5);
    expect(attendedDays(counts)).toBe(4);
  });

  it("P2 A1 LV2 → 66.67% (Leave not counted, OQ-22)", () => {
    const counts = countByStatus(records({ PRESENT: 2, ABSENT: 1, LEAVE: 2 }));
    expect(attendancePercent(counts)).toBe("66.67%");
    expect(countedDays(counts)).toBe(3);
    expect(attendedDays(counts)).toBe(2);
  });

  it("only leave and holidays → —", () => {
    expect(
      attendancePercent(countByStatus(records({ LEAVE: 2, HOLIDAY: 1 }))),
    ).toBe("—");
  });

  it("nothing → —", () => {
    expect(attendancePercent(countByStatus([]))).toBe("—");
  });

  it("only holidays → —", () => {
    expect(attendancePercent(countByStatus(records({ HOLIDAY: 3 })))).toBe("—");
  });

  it("rounds half up to 2 decimals", () => {
    // 62 / 65 = 95.384… → 95.38
    expect(
      attendancePercent(countByStatus(records({ PRESENT: 62, ABSENT: 3 }))),
    ).toBe("95.38%");
    // 1 / 3 = 33.333… → 33.33; 2 / 3 = 66.666… → 66.67
    expect(
      attendancePercent(countByStatus(records({ PRESENT: 1, ABSENT: 2 }))),
    ).toBe("33.33%");
    expect(
      attendancePercent(countByStatus(records({ PRESENT: 2, ABSENT: 1 }))),
    ).toBe("66.67%");
    // 0.5 / 16 = 3.125 → 3.13 (half up)
    expect(
      attendancePercent(countByStatus(records({ HALF_DAY: 1, ABSENT: 15 }))),
    ).toBe("3.13%");
  });

  it("gives 100.00% and 0.00% at the ends", () => {
    expect(attendancePercent(countByStatus(records({ LATE: 4 })))).toBe(
      "100.00%",
    );
    expect(attendancePercent(countByStatus(records({ ABSENT: 4 })))).toBe(
      "0.00%",
    );
  });
});

describe("daysInMonth", () => {
  it("Feb 2027 = 28, Feb 2028 = 29", () => {
    expect(daysInMonth("2027-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
  });

  it("knows 30- and 31-day months", () => {
    expect(daysInMonth("2026-11")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
    expect(daysInMonth("2027-01")).toBe(31);
  });

  it("refuses what isn't a month", () => {
    expect(() => daysInMonth("2026-13")).toThrow();
    expect(isMonth("2026-1")).toBe(false);
    expect(isMonth("2026-01")).toBe(true);
  });
});

describe("isFutureDate", () => {
  it("is true only after today", () => {
    expect(isFutureDate("2026-12-20", "2026-12-19")).toBe(true);
    expect(isFutureDate("2026-12-19", "2026-12-19")).toBe(false);
    expect(isFutureDate("2026-11-30", "2026-12-19")).toBe(false);
    expect(isFutureDate("2027-01-01", "2026-12-31")).toBe(true);
  });
});

describe("statuses", () => {
  it("has a letter, label and colour for every status", () => {
    expect(ATTENDANCE_STATUSES.map((s) => STATUS_INFO[s].letter)).toEqual([
      "P",
      "L",
      "A",
      "F",
      "H",
      "LV",
    ]);
    expect(STATUS_INFO.PRESENT.tone).toBe("success");
    expect(STATUS_INFO.LATE.tone).toBe("warning");
    expect(STATUS_INFO.ABSENT.tone).toBe("danger");
    expect(STATUS_INFO.HALF_DAY.tone).toBe("info");
    expect(STATUS_INFO.HOLIDAY.tone).toBe("neutral");
  });

  it("offers only Present, Late, Absent and Half Day on the entry pages", () => {
    expect(ENTRY_STATUSES).toEqual(["PRESENT", "LATE", "ABSENT", "HALF_DAY"]);
    expect(isEntryStatus("HOLIDAY")).toBe(false);
    expect(isEntryStatus("LEAVE")).toBe(false);
    expect(isEntryStatus("LATE")).toBe(true);
  });

  it("lets a row save Leave as a fifth status, never Holiday", () => {
    expect(ROW_STATUSES).toEqual([
      "PRESENT",
      "LATE",
      "ABSENT",
      "HALF_DAY",
      "LEAVE",
    ]);
  });

  it("adds LV Leave to the reports' legend", () => {
    expect(LEGEND_STATUSES.map((s) => STATUS_INFO[s].letter)).toEqual([
      "P",
      "L",
      "A",
      "F",
      "H",
      "LV",
    ]);
    expect(STATUS_INFO.LEAVE.label).toBe("Leave");
  });
});

describe("a row's starting radio and its Leave radio (BR-T5)", () => {
  it("starts as Leave for a student on approved leave with nothing saved", () => {
    expect(startingStatus(null, true)).toBe("LEAVE");
    expect(startingStatus(null, false)).toBe("PRESENT");
  });

  it("never replaces a saved status, on leave or not", () => {
    expect(startingStatus("ABSENT", true)).toBe("ABSENT");
    expect(startingStatus("HALF_DAY", true)).toBe("HALF_DAY");
    expect(startingStatus("LEAVE", true)).toBe("LEAVE");
    expect(startingStatus("LEAVE", false)).toBe("LEAVE");
    expect(startingStatus("LATE", false)).toBe("LATE");
  });

  it("starts a saved Holiday (the checkbox shows it) as Leave or Present", () => {
    expect(startingStatus("HOLIDAY", true)).toBe("LEAVE");
    expect(startingStatus("HOLIDAY", false)).toBe("PRESENT");
  });

  it("offers Leave on approved leave, or where Leave is saved already", () => {
    expect(offersLeave({ onLeave: true, status: "PRESENT" })).toBe(true);
    expect(offersLeave({ onLeave: false, status: "LEAVE" })).toBe(true);
    expect(offersLeave({ onLeave: false, status: "ABSENT" })).toBe(false);
  });
});

describe("months", () => {
  it("writes a month as the reports do", () => {
    expect(formatMonth("2026-12")).toBe("December 2026");
    expect(formatMonth("2027-01")).toBe("January 2027");
    expect(() => formatMonth("2026-13")).toThrow();
  });

  it("finds a date's month and a month's first and last days", () => {
    expect(monthOf("2026-12-19")).toBe("2026-12");
    expect(monthBounds("2027-02")).toEqual({
      first: "2027-02-01",
      last: "2027-02-28",
    });
    expect(monthBounds("2028-02").last).toBe("2028-02-29");
    expect(monthBounds("2026-12").last).toBe("2026-12-31");
  });

  it("puts each record on its day of the month, null on the others", () => {
    const days = statusByDay("2027-02", [
      { date: "2027-02-01", status: "PRESENT" },
      { date: "2027-02-14", status: "HOLIDAY" },
      { date: "2027-02-28", status: "HALF_DAY" },
      // Another month's record is left out.
      { date: "2027-03-01", status: "ABSENT" },
    ]);
    expect(days).toHaveLength(28);
    expect(days[0]).toBe("PRESENT");
    expect(days[13]).toBe("HOLIDAY");
    expect(days[27]).toBe("HALF_DAY");
    expect(days.filter((day) => day !== null)).toHaveLength(3);
  });
});
