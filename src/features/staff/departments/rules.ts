// A-49 Department rules (PRD §4.3 Staff, BR-G1, BR-G3). Pure: the form, the
// server actions and the unit tests share them. The name follows BR-G1 like
// every name + status table (lib/name-status.ts).
import {
  isOfferedTeacher,
  type TeacherAccount,
} from "@/features/staff/teachers";

/** user.id is VARCHAR(191): a longer id can't be a real account. */
export const USER_ID_MAX_LENGTH = 191;

export const DEPARTMENT_MESSAGES = {
  managerGone: "The selected manager is no longer available",
  inUse: "This department has staff or students and can't be deleted.",
} as const;

/** "Teacher One (teacher1@school.test)": two teachers may share a name. */
export function managerLabel(manager: { name: string; email: string }): string {
  return `${manager.name} (${manager.email})`;
}

/**
 * Whether the chosen manager can be saved: none at all, or a teacher
 * account that isn't inactive staff (BR-P6), unless the department already
 * has them (`keptManagerId`, its saved manager). `account` is what the
 * database has for that id (null when there is no such account). Returns
 * the message, or null when fine.
 */
export function managerProblem(
  managerUserId: string | null,
  account: TeacherAccount | null,
  keptManagerId: string | null = null,
): string | null {
  if (managerUserId === null) return null;
  return isOfferedTeacher(account, managerUserId === keptManagerId)
    ? null
    : DEPARTMENT_MESSAGES.managerGone;
}
