// A-49 Department rules (PRD §4.3 Staff, BR-G1, BR-G3). Pure: the form, the
// server actions and the unit tests share them. The name follows BR-G1 like
// every name + status table (lib/name-status.ts).

/**
 * The accounts a department's manager can be. Staff are not built yet, so
 * today these are the teacher accounts; the Staff module will widen this to
 * every staff member's account (PRD §6 staff.user_id).
 */
export const MANAGER_ROLE = "teacher";

/** user.id is VARCHAR(191): a longer id can't be a real account. */
export const USER_ID_MAX_LENGTH = 191;

export const DEPARTMENT_MESSAGES = {
  managerGone: "The selected manager is no longer available",
  hasStudents: "This department has students and can't be deleted.",
} as const;

/** "Teacher One (teacher1@school.test)": two teachers may share a name. */
export function managerLabel(manager: { name: string; email: string }): string {
  return `${manager.name} (${manager.email})`;
}

/**
 * Whether the chosen manager can be saved: none at all, or an account with
 * the manager role. `account` is what the database has for that id (null
 * when there is no such account). Returns the message, or null when fine.
 */
export function managerProblem(
  managerUserId: string | null,
  account: { role: string } | null,
): string | null {
  if (managerUserId === null) return null;
  return account?.role === MANAGER_ROLE
    ? null
    : DEPARTMENT_MESSAGES.managerGone;
}
