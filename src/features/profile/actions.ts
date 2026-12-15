"use server";

// My Profile and Update Password, for every role (A-51, A-52, T-16, S-11).
// Both act only on the signed-in user: the id comes from the session, never
// from the request.
import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { fieldErrorsOf, type ActionResult } from "@/lib/action-result";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { PROFILE_MESSAGES as M } from "./messages";
import {
  clearWrongPasswords,
  isLockedOut,
  recordWrongPassword,
} from "./password-attempts";
import { PASSWORD_PATH, PROFILE_PATH } from "./rules";
import { changePasswordSchema, profileSchema } from "./schemas";

/** Saves name, phone and date of birth. Email is not editable here. */
export async function updateProfile(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher", "student");

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: M.checkFields,
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }
  const { name, phone, dateOfBirth } = parsed.data;

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        name,
        phone: phone === "" ? null : phone,
        dateOfBirth: dateOfBirth === "" ? null : fromIsoDate(dateOfBirth),
      },
    });
  } catch (error) {
    logActionError("updateProfile", error);
    return { ok: false, error: M.profileUpdateFailed };
  }

  // The session is read from the database on every request (no cookie
  // cache), so the next render shows the new name in the top bar too.
  revalidatePath(PROFILE_PATH[user.role], "layout");
  return { ok: true };
}

/**
 * Changes the password with Better Auth, which checks the current one. Every
 * session of the user ends; this browser gets a new one and stays signed in.
 */
export async function changePassword(input: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher", "student");

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: M.checkFields,
      fieldErrors: fieldErrorsOf(parsed.error),
    };
  }

  const now = Date.now();
  if (isLockedOut(user.id, now)) {
    return { ok: false, error: M.tooManyAttempts };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD") {
      recordWrongPassword(user.id, now);
      return {
        ok: false,
        error: M.checkFields,
        fieldErrors: { currentPassword: M.currentPasswordIncorrect },
      };
    }
    logActionError("changePassword", error);
    return { ok: false, error: M.passwordUpdateFailed };
  }

  clearWrongPasswords(user.id);
  if (user.role === "student") {
    // A student given the default password has now chosen their own: the
    // other student pages open again (PRD §3.5).
    try {
      await prisma.student.updateMany({
        where: { userId: user.id, mustChangePassword: true },
        data: { mustChangePassword: false },
      });
    } catch (error) {
      logActionError("changePassword", error);
      return { ok: false, error: M.passwordUpdateFailed };
    }
  }
  revalidatePath(PASSWORD_PATH[user.role]);
  return { ok: true };
}
