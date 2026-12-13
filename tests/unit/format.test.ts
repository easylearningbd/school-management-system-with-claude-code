import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatLongDate,
  formatWeekdayDate,
  greetingFor,
  initialsOf,
} from "@/lib/format";

// Instants are given in UTC; the school reads them in Asia/Dhaka (UTC+6).
const at = (iso: string) => new Date(iso);

describe("dates in the school time zone", () => {
  it("formats the design's examples", () => {
    const thursday = at("2026-12-10T03:00:00Z"); // 09:00 in Dhaka
    expect(formatDate(thursday)).toBe("10 Dec 2026");
    expect(formatLongDate(thursday)).toBe("Thursday, 10 Dec 2026");
    expect(formatWeekdayDate(thursday)).toBe("Thu, 10 Dec 2026");
  });

  it("pads the day to two digits (BR-G6)", () => {
    expect(formatDate(at("2026-12-05T06:00:00Z"))).toBe("05 Dec 2026");
  });

  it("uses Sep, never Sept", () => {
    expect(formatDate(at("2026-09-15T06:00:00Z"))).toBe("15 Sep 2026");
  });

  it("is already the next day in Dhaka late in the UTC evening", () => {
    // 19:30 UTC on 31 Dec is 01:30 on 1 Jan in Dhaka.
    expect(formatLongDate(at("2026-12-31T19:30:00Z"))).toBe(
      "Friday, 01 Jan 2027",
    );
  });
});

describe("greetingFor", () => {
  it.each([
    ["2026-12-10T18:00:00Z", "Good morning"], // 00:00 in Dhaka
    ["2026-12-10T05:59:00Z", "Good morning"], // 11:59
    ["2026-12-10T06:00:00Z", "Good afternoon"], // 12:00
    ["2026-12-10T10:59:00Z", "Good afternoon"], // 16:59
    ["2026-12-10T11:00:00Z", "Good evening"], // 17:00
    ["2026-12-10T17:59:00Z", "Good evening"], // 23:59
  ])("%s → %s", (iso, greeting) => {
    expect(greetingFor(at(iso))).toBe(greeting);
  });
});

describe("initialsOf", () => {
  it.each([
    ["Kamal Hossain", "KH"],
    ["Nusrat Jahan Mim", "NM"],
    ["farzana rahman", "FR"],
    ["Admin", "A"],
    ["  Rafia   Islam  ", "RI"],
    ["", ""],
  ])("%j → %j", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});
