"use server";

import { headers } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { auth } from "@/lib/auth";
import { getCurrentUser } from "@/lib/permissions";
import { LOGIN_PATH, portalForRole } from "./rules";

/**
 * Ends the session on the server (the session row is deleted and the cookie
 * cleared), then sends the user to their own sign-in page. The redirect
 * replaces the history entry, so Back does not return to the dashboard.
 */
export async function signOut(): Promise<void> {
  const current = await getCurrentUser();
  if (current) {
    await auth.api.signOut({ headers: await headers() });
  }
  const portal = current ? portalForRole(current.user.role) : "student";
  redirect(LOGIN_PATH[portal], RedirectType.replace);
}
