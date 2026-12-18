import { describe, expect, it } from "vitest";
import {
  formatCalendarDate,
  formatClockTime,
  formatDate,
  formatDateTime,
  formatFullCalendarDate,
  formatListDateTime,
  formatLongDate,
  formatWeekdayDate,
  fromIsoDate,
  greetingFor,
  initialsOf,
  formatShortClockTime,
  todayAtSchool,
  toIsoDate,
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

// The first letters of the first two words (profile task decision).
describe("initialsOf", () => {
  it.each([
    ["Kamal Hossain", "KH"],
    ["Nusrat Jahan Mim", "NJ"],
    ["Md. Kamal Hossain", "MK"],
    ["farzana rahman", "FR"],
    ["Admin", "A"],
    ["  Rafia   Islam  ", "RI"],
    ["", ""],
  ])("%j → %j", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});

// A DATE column (date of birth) is read back as midnight UTC.
describe("calendar dates", () => {
  it("are shown as their own day, whatever the time zone", () => {
    expect(formatCalendarDate(at("2022-09-07T00:00:00Z"))).toBe("07 Sep 2022");
    expect(formatCalendarDate(at("1999-12-31T00:00:00Z"))).toBe("31 Dec 1999");
  });

  it("are written in full as a student's attendance lists them", () => {
    expect(formatFullCalendarDate(fromIsoDate("2026-12-01"))).toBe(
      "Tuesday 1 December 2026",
    );
    expect(formatFullCalendarDate(fromIsoDate("2026-12-13"))).toBe(
      "Sunday 13 December 2026",
    );
    expect(formatFullCalendarDate(fromIsoDate("2027-01-31"))).toBe(
      "Sunday 31 January 2027",
    );
  });

  it("go to and from the date input's value unchanged", () => {
    expect(toIsoDate(fromIsoDate("2022-09-07"))).toBe("2022-09-07");
    expect(fromIsoDate("2022-09-07").toISOString()).toBe(
      "2022-09-07T00:00:00.000Z",
    );
  });
});

describe("todayAtSchool", () => {
  it.each([
    ["2026-12-13T17:59:00Z", "2026-12-13"], // 23:59 in Dhaka
    ["2026-12-13T18:00:00Z", "2026-12-14"], // 00:00 in Dhaka
    ["2026-01-05T03:00:00Z", "2026-01-05"],
  ])("%s → %s", (iso, today) => {
    expect(todayAtSchool(at(iso))).toBe(today);
  });
});

describe("formatClockTime", () => {
  it.each([
    ["14:00", "02:00 PM"], // Time Schedule.png
    ["13:15", "01:15 PM"],
    ["07:30", "07:30 AM"],
    ["11:59", "11:59 AM"],
    ["12:00", "12:00 PM"], // noon is PM
    ["12:59", "12:59 PM"],
    ["00:00", "12:00 AM"], // midnight is 12 AM
    ["00:30", "12:30 AM"],
    ["23:59", "11:59 PM"],
    ["22:00", "10:00 PM"],
  ])("%s → %s", (time, shown) => {
    expect(formatClockTime(time)).toBe(shown);
  });

  it.each(["", "7:30", "24:00", "12:60", "14:00:00", "noon"])(
    "leaves %j as it is",
    (text) => {
      expect(formatClockTime(text)).toBe(text);
    },
  );
});

describe("formatShortClockTime (BR-G6, the printable routine)", () => {
  it.each([
    ["09:00", "9:00 AM"],
    ["09:59", "9:59 AM"],
    ["10:00", "10:00 AM"],
    ["12:00", "12:00 PM"],
    ["13:30", "1:30 PM"],
    ["00:05", "12:05 AM"],
  ])("%s → %s", (time, shown) => {
    expect(formatShortClockTime(time)).toBe(shown);
  });

  it.each(["", "9:00", "24:00", "noon"])("leaves %j as it is", (text) => {
    expect(formatShortClockTime(text)).toBe(text);
  });
});

describe("formatDateTime (printouts)", () => {
  it("stamps the moment at the school", () => {
    // 23:40 UTC on 14 Dec is 05:40 on 15 Dec in Dhaka.
    expect(formatDateTime(at("2026-12-14T23:40:00Z"))).toBe(
      "15 Dec 2026, 05:40 AM",
    );
    expect(formatDateTime(at("2026-12-15T08:05:00Z"))).toBe(
      "15 Dec 2026, 02:05 PM",
    );
    expect(formatDateTime(at("2026-12-15T18:00:00Z"))).toBe(
      "16 Dec 2026, 12:00 AM",
    );
  });
});

describe("formatListDateTime (lists)", () => {
  it("drops the hour's leading zero", () => {
    // 23:12 UTC on 4 Dec is 05:12 on 5 Dec in Dhaka.
    expect(formatListDateTime(at("2026-12-04T23:12:00Z"))).toBe(
      "05 Dec 2026, 5:12 AM",
    );
    expect(formatListDateTime(at("2026-12-15T06:30:00Z"))).toBe(
      "15 Dec 2026, 12:30 PM",
    );
  });
});
