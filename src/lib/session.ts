// The working session of this request (BR-G4, CLAUDE.md §6). Every query
// and write of a session-scoped ([S]) table filters by getWorkingSession().
// Callers check the role first.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import {
  pickWorkingSession,
  WORKING_SESSION_COOKIE,
  type SessionBar,
  type WorkingSession,
} from "@/features/academic-session/rules";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/permissions";

/**
 * The active sessions, newest first, and the one this request works in.
 * Only admins get the list: they alone can switch. Cached per request, so
 * the layout and its page share one lookup.
 */
export const getSessionBar = cache(async (): Promise<SessionBar> => {
  const current = await getCurrentUser();
  // Signed out never reaches here (requireRole runs first); if it did, it
  // would get the least privileged view.
  const role = current?.user.role ?? "student";
  const options = await prisma.academicSession.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "desc" },
    select: { id: true, name: true, isCurrent: true },
  });
  // The cookie only picks among sessions an admin may see anyway, and
  // pickWorkingSession ignores any value that isn't one of them.
  const chosen =
    role === "admin"
      ? (await cookies()).get(WORKING_SESSION_COOKIE)?.value
      : undefined;
  return {
    working: pickWorkingSession(options, role, chosen),
    options: role === "admin" ? options : [],
  };
});

/** The session this request reads and writes [S] rows in; null if none exists. */
export async function getWorkingSession(): Promise<WorkingSession | null> {
  return (await getSessionBar()).working;
}
