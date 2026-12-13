// Profile rules (PRD §3.5, §4.3 A-51/A-52). Pure functions only, so they run
// anywhere (server, client, tests).
import type { Role } from "@/features/auth/rules";

/** Each role's My Profile tab, inside that role's own area. */
export const PROFILE_PATH: Record<Role, string> = {
  admin: "/admin/profile",
  teacher: "/teacher/profile",
  student: "/dashboard/profile",
};

/** Each role's Update Password tab. */
export const PASSWORD_PATH: Record<Role, string> = {
  admin: `${PROFILE_PATH.admin}/password`,
  teacher: `${PROFILE_PATH.teacher}/password`,
  student: `${PROFILE_PATH.student}/password`,
};

/** The My Profile tab in edit mode (the Edit form has no design). */
export function editProfilePath(role: Role): string {
  return `${PROFILE_PATH[role]}?edit=1`;
}

export const PHONE_MIN = 7;
export const PHONE_MAX = 20;

/** Digits, spaces, "+" and "-" only, 7–20 characters, and at least one digit. */
export function isValidPhone(value: string): boolean {
  return (
    value.length >= PHONE_MIN &&
    value.length <= PHONE_MAX &&
    /^[0-9+\- ]+$/.test(value) &&
    /[0-9]/.test(value)
  );
}

/** A date of birth must be after this day (and before today). */
export const EARLIEST_DATE_OF_BIRTH = "1900-01-01";

/** "2022-09-07" that names a real day (not "2023-02-30"). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export type DateOfBirthProblem = "invalid" | "not-past" | "too-early";

/**
 * What is wrong with a date of birth, or null when it is fine. `today` is the
 * school's date ("2026-12-14"). Both are "YYYY-MM-DD", which sort as text.
 */
export function dateOfBirthProblem(
  value: string,
  today: string,
): DateOfBirthProblem | null {
  if (!isIsoDate(value)) return "invalid";
  if (value >= today) return "not-past";
  if (value <= EARLIEST_DATE_OF_BIRTH) return "too-early";
  return null;
}

// Wrong current passwords on Update Password, per account. Better Auth's own
// limit only covers requests to /api/auth, not the server action.
export const PASSWORD_FAILURE_LIMIT = 5;
export const PASSWORD_FAILURE_WINDOW_MS = 15 * 60 * 1000;

/** The failures (epoch ms) that still count at `now`. */
export function recentFailures(
  failures: readonly number[],
  now: number,
): number[] {
  return failures.filter(
    (time) => time <= now && now - time < PASSWORD_FAILURE_WINDOW_MS,
  );
}

/** True once the account has had too many wrong current passwords. */
export function isPasswordChangeLocked(
  failures: readonly number[],
  now: number,
): boolean {
  return recentFailures(failures, now).length >= PASSWORD_FAILURE_LIMIT;
}
