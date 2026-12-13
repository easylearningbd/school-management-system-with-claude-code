// Wrong current passwords on Update Password, counted per account in server
// memory (like Better Auth's own counters): they reset when the server
// restarts and are not shared between server instances.
import "server-only";
import { isPasswordChangeLocked, recentFailures } from "./rules";

const failuresByUser = new Map<string, number[]>();

/** Drops failures that no longer count, so the map cannot grow without end. */
function failuresOf(userId: string, now: number): number[] {
  const kept = recentFailures(failuresByUser.get(userId) ?? [], now);
  if (kept.length > 0) failuresByUser.set(userId, kept);
  else failuresByUser.delete(userId);
  return kept;
}

export function isLockedOut(userId: string, now: number): boolean {
  return isPasswordChangeLocked(failuresOf(userId, now), now);
}

export function recordWrongPassword(userId: string, now: number): void {
  failuresByUser.set(userId, [...failuresOf(userId, now), now]);
}

export function clearWrongPasswords(userId: string): void {
  failuresByUser.delete(userId);
}
