// Online admission rules (P-03, A-35; BR-O2, BR-O3, OQ-8): application
// numbers, the sessions offered, the sender's IP, the rate limit, the
// review fields and the admin list's filters.
import { describe, expect, it } from "vitest";
import {
  admissionFileIsDownload,
  admissionYear,
  applicationNumber,
  clientIp,
  isRateLimited,
  offeredSessions,
  parseAdmissionFilter,
  reviewOf,
} from "@/features/admission/rules";

describe("applicationNumber (BR-O2)", () => {
  it("is ADM-<year>-<4 digits>", () => {
    expect(applicationNumber(2026, 1)).toBe("ADM-2026-0001");
    expect(applicationNumber(2026, 2)).toBe("ADM-2026-0002");
    expect(applicationNumber(2027, 418)).toBe("ADM-2027-0418");
  });

  it("keeps counting past 9999 instead of wrapping", () => {
    expect(applicationNumber(2026, 10000)).toBe("ADM-2026-10000");
  });

  it("takes the year from the school's date", () => {
    expect(admissionYear("2026-12-31")).toBe(2026);
    expect(admissionYear("2027-01-01")).toBe(2027);
  });
});

describe("offeredSessions", () => {
  const session = (
    name: string,
    isCurrent = false,
    status: "ACTIVE" | "INACTIVE" = "ACTIVE",
  ) => ({ name, isCurrent, status });

  it("offers the current session and the later active ones, oldest first", () => {
    const sessions = [
      session("2028"),
      session("2025"),
      session("2026", true),
      session("2027"),
      session("2029", false, "INACTIVE"),
    ];
    expect(offeredSessions(sessions).map((s) => s.name)).toEqual([
      "2026",
      "2027",
      "2028",
    ]);
  });

  it("offers nothing without an active current session", () => {
    expect(offeredSessions([session("2026"), session("2027")])).toEqual([]);
    expect(
      offeredSessions([session("2026", true, "INACTIVE"), session("2027")]),
    ).toEqual([]);
  });
});

describe("clientIp", () => {
  const from = (values: Record<string, string>) => (name: string) =>
    values[name] ?? null;

  it("takes the first X-Forwarded-For address", () => {
    expect(
      clientIp(from({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" })),
    ).toBe("203.0.113.7");
  });

  it("falls back to X-Real-IP, then to unknown", () => {
    expect(clientIp(from({ "x-real-ip": "198.51.100.2" }))).toBe(
      "198.51.100.2",
    );
    expect(clientIp(from({ "x-forwarded-for": " , " }))).toBe("unknown");
    expect(clientIp(from({}))).toBe("unknown");
  });
});

describe("isRateLimited (BR-O3)", () => {
  it("refuses the 6th application of the hour", () => {
    expect(isRateLimited(0)).toBe(false);
    expect(isRateLimited(4)).toBe(false);
    expect(isRateLimited(5)).toBe(true);
  });
});

describe("reviewOf (OQ-8)", () => {
  const now = new Date("2026-12-20T05:00:00Z");

  it("sets who and when on Approved and Rejected", () => {
    expect(reviewOf("APPROVED", "u1", now)).toEqual({
      reviewedById: "u1",
      reviewedAt: now,
    });
    expect(reviewOf("REJECTED", "u1", now)).toEqual({
      reviewedById: "u1",
      reviewedAt: now,
    });
  });

  it("clears them on Pending", () => {
    expect(reviewOf("PENDING", "u1", now)).toEqual({
      reviewedById: null,
      reviewedAt: null,
    });
  });
});

describe("parseAdmissionFilter", () => {
  it("reads ?class=, ?status= and the keyword's words", () => {
    expect(
      parseAdmissionFilter({
        class: "3",
        status: "APPROVED",
        q: " Ayaan  01711 ",
      }),
    ).toEqual({ classId: 3, status: "APPROVED", words: ["Ayaan", "01711"] });
  });

  it("ignores anything odd", () => {
    expect(
      parseAdmissionFilter({ class: "x", status: "DONE", q: ["", "b"] }),
    ).toEqual({ classId: null, status: null, words: [] });
    expect(parseAdmissionFilter({ q: "a b c d e f g" }).words).toHaveLength(5);
  });
});

describe("admissionFileIsDownload", () => {
  it("downloads the document; photos open in the page", () => {
    expect(admissionFileIsDownload("DOCUMENT")).toBe(true);
    expect(admissionFileIsDownload("STUDENT_IMAGE")).toBe(false);
    expect(admissionFileIsDownload("MOTHER_IMAGE")).toBe(false);
  });
});
