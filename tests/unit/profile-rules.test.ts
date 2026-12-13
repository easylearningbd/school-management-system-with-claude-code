import { describe, expect, it } from "vitest";
import {
  dateOfBirthProblem,
  editProfilePath,
  isIsoDate,
  isPasswordChangeLocked,
  isValidPhone,
  PASSWORD_FAILURE_LIMIT,
  PASSWORD_FAILURE_WINDOW_MS,
  PASSWORD_PATH,
  PROFILE_PATH,
  recentFailures,
} from "@/features/profile/rules";

describe("profile routes", () => {
  it("each role has its profile inside its own area", () => {
    expect(PROFILE_PATH).toEqual({
      admin: "/admin/profile",
      teacher: "/teacher/profile",
      student: "/dashboard/profile",
    });
    expect(PASSWORD_PATH).toEqual({
      admin: "/admin/profile/password",
      teacher: "/teacher/profile/password",
      student: "/dashboard/profile/password",
    });
    expect(editProfilePath("teacher")).toBe("/teacher/profile?edit=1");
  });
});

describe("isValidPhone", () => {
  it.each(["0171120", "+880 1711-204518", "01711 204 518", "1".repeat(20)])(
    "%j is valid",
    (value) => {
      expect(isValidPhone(value)).toBe(true);
    },
  );

  it.each(["", "017112", "1".repeat(21), "0171120a", "(017)11204", "-------"])(
    "%j is not",
    (value) => {
      expect(isValidPhone(value)).toBe(false);
    },
  );
});

describe("isIsoDate", () => {
  it.each(["2026-12-14", "2024-02-29", "1900-01-01"])(
    "%j is a day",
    (value) => {
      expect(isIsoDate(value)).toBe(true);
    },
  );

  it.each([
    "2023-02-29",
    "2026-13-01",
    "2026-04-31",
    "2026-1-5",
    "20261214",
    "",
  ])("%j is not", (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe("dateOfBirthProblem", () => {
  const today = "2026-12-14";
  it.each([
    ["2026-12-13", null],
    ["1900-01-02", null],
    ["2026-12-14", "not-past"],
    ["2027-01-01", "not-past"],
    ["1900-01-01", "too-early"],
    ["1850-07-01", "too-early"],
    ["2026-02-30", "invalid"],
    ["not a date", "invalid"],
  ])("%j → %j", (value, problem) => {
    expect(dateOfBirthProblem(value, today)).toBe(problem);
  });
});

describe("wrong current passwords", () => {
  const now = 1_000_000_000_000;
  const minutes = (n: number) => n * 60 * 1000;

  it("5 wrong passwords within 15 minutes lock the account", () => {
    expect(PASSWORD_FAILURE_LIMIT).toBe(5);
    expect(PASSWORD_FAILURE_WINDOW_MS).toBe(minutes(15));
    const four = [1, 2, 3, 4].map((n) => now - minutes(n));
    expect(isPasswordChangeLocked(four, now)).toBe(false);
    expect(isPasswordChangeLocked([...four, now], now)).toBe(true);
  });

  it("failures older than 15 minutes no longer count", () => {
    const failures = [
      now - minutes(15), // exactly 15 minutes ago: expired
      now - minutes(14),
      now - minutes(10),
      now - minutes(5),
      now - minutes(1),
    ];
    expect(recentFailures(failures, now)).toHaveLength(4);
    expect(isPasswordChangeLocked(failures, now)).toBe(false);
    expect(isPasswordChangeLocked(failures, now - 1)).toBe(true);
  });

  it("the lock lifts once the oldest counted failure expires", () => {
    const failures = [0, 1, 2, 3, 4].map((n) => now + minutes(n));
    expect(isPasswordChangeLocked(failures, now + minutes(14))).toBe(true);
    expect(isPasswordChangeLocked(failures, now + minutes(15))).toBe(false);
  });
});
