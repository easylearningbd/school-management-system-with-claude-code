// Academic sessions (PRD §6.1, BR-G4): which session a request works in, and
// how the top bar's list tags them. Pure, so tests need no database.
import type { Role } from "@/features/auth/rules";
import { parseRecordId } from "@/lib/record";

/** The cookie that keeps the session an admin chose in the top bar. */
export const WORKING_SESSION_COOKIE = "working_session";

/** An active session, as the top bar lists it: newest first. */
export type SessionOption = { id: number; name: string; isCurrent: boolean };

/** The session a page reads and writes session-scoped ([S]) rows in. */
export type WorkingSession = { id: number; name: string };

/** What the top bar shows: the working session and, for admins, the list. */
export type SessionBar = {
  working: WorkingSession | null;
  options: SessionOption[];
};

export const SESSION_MESSAGES = {
  unavailable: "This session is no longer available",
  switchFailed: "We couldn't switch the session. Please try again.",
  none: "No academic session is set up yet.",
} as const;

/**
 * BR-G4: an admin works in the session chosen in the top bar while it is
 * still active. Everyone else, and an admin who chose none, works in the
 * current session. If no active session is current (only a bad database
 * edit can do that), the newest active one is used.
 */
export function pickWorkingSession(
  options: readonly SessionOption[],
  role: Role,
  chosen: string | undefined,
): WorkingSession | null {
  const chosenId =
    role === "admin" && chosen !== undefined ? parseRecordId(chosen) : null;
  const found =
    options.find((option) => option.id === chosenId) ??
    options.find((option) => option.isCurrent) ??
    options[0];
  return found ? { id: found.id, name: found.name } : null;
}

export type SessionTag = "Current" | "Upcoming";

/**
 * The tag next to a session in the switcher (admin-shell design): the
 * current one, and the newer ones listed above it, which are upcoming.
 */
export function sessionTag(
  options: readonly SessionOption[],
  option: SessionOption,
): SessionTag | null {
  if (option.isCurrent) return "Current";
  const current = options.findIndex((o) => o.isCurrent);
  return current !== -1 && options.indexOf(option) < current
    ? "Upcoming"
    : null;
}
