"use server";

// The admin's session switcher (top bar; PRD §2.2, BR-G4). Admin only:
// teachers and students always work in the current session.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import type { ActionResult } from "@/lib/action-result";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { SESSION_MESSAGES, WORKING_SESSION_COOKIE } from "./rules";

const M = SESSION_MESSAGES;

/** A year: the choice outlives the sign-in, as the design's switcher implies. */
const ONE_YEAR = 60 * 60 * 24 * 365;

export async function selectWorkingSession(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const sessionId = recordIdSchema.safeParse(id);
  if (!sessionId.success) return { ok: false, error: M.unavailable };

  try {
    const session = await prisma.academicSession.findFirst({
      where: { id: sessionId.data, status: "ACTIVE" },
      select: { id: true },
    });
    if (!session) {
      // Closed or removed meanwhile: refresh the list the admin sees.
      revalidatePath("/admin", "layout");
      return { ok: false, error: M.unavailable };
    }
  } catch (error) {
    logActionError("switch session", error);
    return { ok: false, error: M.switchFailed };
  }

  (await cookies()).set(WORKING_SESSION_COOKIE, String(sessionId.data), {
    httpOnly: true,
    sameSite: "lax",
    // Like Better Auth's own cookies: Secure when the site runs on HTTPS.
    secure: process.env.BETTER_AUTH_URL?.startsWith("https://") ?? false,
    // Only the admin area reads it.
    path: "/admin",
    maxAge: ONE_YEAR,
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
