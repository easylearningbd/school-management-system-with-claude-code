// Leave rules (PRD §7 BR-L1-BR-L4, OQ-22): days, overlaps, date limits, how
// the lists write a request, and who decided it.
import { describe, expect, it } from "vitest";
import {
  LEAVE_MESSAGES as M,
  LEAVE_STATUS_INFO,
  MAX_LEAVE_DAYS,
  blocksOverlap,
  dayCount,
  decisionAfterSave,
  formatLeaveDates,
  formatLeaveRange,
  isLeaveStatus,
  leaveDatesError,
  leaveDays,
  overlaps,
  summarizeLeave,
  uncoveredRanges,
  type LeaveCover,
} from "@/features/leave/rules";

describe("leaveDays (BR-L1)", () => {
  it("counts calendar days with both ends", () => {
    expect(leaveDays("2026-12-20", "2026-12-22")).toBe(3);
    expect(leaveDays("2026-12-20", "2026-12-20")).toBe(1);
  });

  it("crosses months, years and a leap day", () => {
    expect(leaveDays("2026-12-30", "2027-01-02")).toBe(4);
    expect(leaveDays("2028-02-28", "2028-03-01")).toBe(3);
    expect(leaveDays("2027-02-28", "2027-03-01")).toBe(2);
  });

  it("counts weekends and holidays: calendar days, not school days", () => {
    // Friday 25 Dec 2026 to Saturday 2 Jan 2027.
    expect(leaveDays("2026-12-25", "2027-01-02")).toBe(9);
  });
});

describe("leaveDatesError", () => {
  it("accepts End on or after Start", () => {
    expect(leaveDatesError("2026-12-20", "2026-12-22")).toBeNull();
    expect(leaveDatesError("2026-12-20", "2026-12-20")).toBeNull();
  });

  it("refuses End before Start", () => {
    expect(leaveDatesError("2026-12-22", "2026-12-20")).toBe(M.endBeforeStart);
  });

  it("allows 60 days and refuses 61", () => {
    expect(MAX_LEAVE_DAYS).toBe(60);
    // 1 Jan + 59 days = 1 Mar 2027 (no leap day): 60 days.
    expect(leaveDays("2027-01-01", "2027-03-01")).toBe(60);
    expect(leaveDatesError("2027-01-01", "2027-03-01")).toBeNull();
    expect(leaveDatesError("2027-01-01", "2027-03-02")).toBe(M.tooLong);
    expect(M.tooLong).toBe("A leave request can be at most 60 days");
  });
});

describe("overlaps (BR-L3)", () => {
  const base = { start: "2026-12-20", end: "2026-12-22" };

  it("finds a shared day, whichever side it is on", () => {
    expect(overlaps(base, { start: "2026-12-21", end: "2026-12-23" })).toBe(
      true,
    );
    expect(overlaps(base, { start: "2026-12-18", end: "2026-12-20" })).toBe(
      true,
    );
    expect(overlaps(base, { start: "2026-12-21", end: "2026-12-21" })).toBe(
      true,
    );
    expect(overlaps(base, { start: "2026-12-01", end: "2026-12-31" })).toBe(
      true,
    );
    expect(overlaps(base, base)).toBe(true);
  });

  it("lets ranges that only meet day after day through", () => {
    expect(overlaps(base, { start: "2026-12-23", end: "2026-12-25" })).toBe(
      false,
    );
    expect(overlaps(base, { start: "2026-12-17", end: "2026-12-19" })).toBe(
      false,
    );
  });

  it("is blocked only by Pending and Approved requests", () => {
    expect(blocksOverlap("PENDING")).toBe(true);
    expect(blocksOverlap("APPROVED")).toBe(true);
    expect(blocksOverlap("REJECTED")).toBe(false);
  });
});

describe("how a request is written", () => {
  it("writes the dates as the designs do", () => {
    expect(formatLeaveDates("2026-12-20", "2026-12-22")).toBe(
      "20 Dec 2026 – 22 Dec 2026",
    );
    expect(formatLeaveRange("2026-12-20", "2026-12-22")).toBe(
      "20 Dec 2026 – 22 Dec 2026 / (3 Days)",
    );
    expect(formatLeaveRange("2026-12-20", "2026-12-20")).toBe(
      "20 Dec 2026 – 20 Dec 2026 / (1 Day)",
    );
    expect(dayCount(2)).toBe("2 Days");
  });

  it("writes the messages with the student and the dates", () => {
    expect(M.studentOverlap("Emily Parker", "2026-12-21", "2026-12-23")).toBe(
      "Emily Parker already has a pending or approved leave for 21 Dec 2026 – 23 Dec 2026.",
    );
    expect(M.ownOverlap("2026-12-21", "2026-12-23")).toBe(
      "You already have a pending or approved leave for 21 Dec 2026 – 23 Dec 2026.",
    );
    expect(M.confirmDelete("Emily Parker", "2026-12-20", "2026-12-22")).toBe(
      "Delete Emily Parker's leave request for 20 Dec 2026 – 22 Dec 2026?",
    );
  });

  it("gives every status a label, a badge and a colour", () => {
    expect(LEAVE_STATUS_INFO.PENDING).toEqual({
      label: "Pending",
      badge: "PENDING",
      tone: "warning",
    });
    expect(LEAVE_STATUS_INFO.APPROVED.tone).toBe("success");
    expect(LEAVE_STATUS_INFO.REJECTED.tone).toBe("danger");
    expect(isLeaveStatus("APPROVED")).toBe(true);
    expect(isLeaveStatus("approved")).toBe(false);
    expect(isLeaveStatus("LEAVE")).toBe(false);
  });
});

describe("decisionAfterSave (BR-L4)", () => {
  const now = new Date("2026-12-19T10:00:00Z");
  const earlier = new Date("2026-12-18T09:00:00Z");
  const approved = {
    status: "APPROVED" as const,
    approvedById: "u-admin1",
    approvedAt: earlier,
  };

  it("records the admin and the time when a request is decided", () => {
    expect(decisionAfterSave(null, "APPROVED", "u-admin2", now)).toEqual({
      approvedById: "u-admin2",
      approvedAt: now,
    });
    const pending = {
      status: "PENDING" as const,
      approvedById: null,
      approvedAt: null,
    };
    expect(decisionAfterSave(pending, "REJECTED", "u-admin2", now)).toEqual({
      approvedById: "u-admin2",
      approvedAt: now,
    });
  });

  it("keeps who decided it when the decision stays the same", () => {
    expect(decisionAfterSave(approved, "APPROVED", "u-admin2", now)).toEqual({
      approvedById: "u-admin1",
      approvedAt: earlier,
    });
  });

  it("records the new admin when the decision changes", () => {
    expect(decisionAfterSave(approved, "REJECTED", "u-admin2", now)).toEqual({
      approvedById: "u-admin2",
      approvedAt: now,
    });
  });

  it("clears the decision when the request goes back to Pending", () => {
    expect(decisionAfterSave(approved, "PENDING", "u-admin2", now)).toEqual({
      approvedById: null,
      approvedAt: null,
    });
    expect(decisionAfterSave(null, "PENDING", "u-admin2", now)).toEqual({
      approvedById: null,
      approvedAt: null,
    });
  });
});

describe("summarizeLeave (Student Details Leave tab)", () => {
  it("counts the requests by status and the approved days only", () => {
    expect(
      summarizeLeave([
        { status: "APPROVED", requests: 2, days: 5 },
        { status: "PENDING", requests: 1, days: 3 },
        { status: "REJECTED", requests: 3, days: 9 },
      ]),
    ).toEqual({
      total: 6,
      approved: 2,
      pending: 1,
      rejected: 3,
      approvedDays: 5,
    });
  });

  it("is all zeros without a request", () => {
    expect(summarizeLeave([])).toEqual({
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      approvedDays: 0,
    });
  });
});

describe("uncoveredRanges (BR-T5: the attendance guard)", () => {
  const approved: LeaveCover = {
    studentId: 1,
    status: "APPROVED",
    start: "2026-12-20",
    end: "2026-12-24",
  };
  const all = [{ start: "2026-12-20", end: "2026-12-24" }];

  it("takes every day away on delete, Pending, Rejected or another student", () => {
    expect(uncoveredRanges(approved, null)).toEqual(all);
    expect(
      uncoveredRanges(approved, { ...approved, status: "PENDING" }),
    ).toEqual(all);
    expect(
      uncoveredRanges(approved, { ...approved, status: "REJECTED" }),
    ).toEqual(all);
    expect(uncoveredRanges(approved, { ...approved, studentId: 2 })).toEqual(
      all,
    );
  });

  it("takes nothing away when the request stays or grows", () => {
    expect(uncoveredRanges(approved, approved)).toEqual([]);
    expect(
      uncoveredRanges(approved, {
        ...approved,
        start: "2026-12-18",
        end: "2026-12-26",
      }),
    ).toEqual([]);
  });

  it("takes the days cut from either end, across a month end", () => {
    expect(
      uncoveredRanges(approved, {
        ...approved,
        start: "2026-12-22",
        end: "2026-12-23",
      }),
    ).toEqual([
      { start: "2026-12-20", end: "2026-12-21" },
      { start: "2026-12-24", end: "2026-12-24" },
    ]);
    expect(
      uncoveredRanges(
        { ...approved, start: "2026-11-29", end: "2026-12-02" },
        { ...approved, start: "2026-12-01", end: "2026-12-02" },
      ),
    ).toEqual([{ start: "2026-11-29", end: "2026-11-30" }]);
  });

  it("takes every day away when the new dates don't share one", () => {
    expect(
      uncoveredRanges(approved, {
        ...approved,
        start: "2026-12-26",
        end: "2026-12-27",
      }),
    ).toEqual(all);
  });

  it("guards only approved leave: a Pending or Rejected request held none", () => {
    for (const status of ["PENDING", "REJECTED"] as const) {
      expect(uncoveredRanges({ ...approved, status }, null)).toEqual([]);
    }
  });

  it("names the student and the date in the refusal", () => {
    expect(M.attendanceRecordsLeave("Emily Parker", "2026-12-21")).toBe(
      "Attendance already records Leave for Emily Parker on 21 Dec 2026. Change that attendance first.",
    );
  });
});
