// Who may open what (PRD §2.3, §3.6). Every protected layout, page, server
// action and route handler calls requireRole(); the proxy is only a shortcut.
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import {
  DASHBOARD_PATH,
  isRole,
  loginRedirectPath,
  REQUEST_PATH_HEADER,
  type Role,
} from "@/features/auth/rules";
import { auth, type AuthSession } from "@/lib/auth";

export type SignedIn<R extends Role = Role> = Omit<AuthSession, "user"> & {
  user: AuthSession["user"] & { role: R };
};

/**
 * The signed-in user for this request, or null. Cached per request, so a
 * layout and its page share one database lookup.
 */
export const getCurrentUser = cache(async (): Promise<SignedIn | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const role: unknown = session.user.role;
  // A role outside the known three can only come from a bad database edit;
  // such an account gets no access anywhere, as if signed out.
  if (!isRole(role)) return null;
  return { ...session, user: { ...session.user, role } };
});

function hasRole<R extends Role>(
  current: SignedIn,
  allowed: readonly R[],
): current is SignedIn<R> {
  return (allowed as readonly Role[]).includes(current.user.role);
}

/**
 * Lets the request through only for a signed-in user with one of `allowed`.
 * Signed out: redirect to the right login page, with a way back. Wrong role:
 * redirect to the user's own dashboard.
 */
export async function requireRole<R extends Role>(
  ...allowed: [R, ...R[]]
): Promise<SignedIn<R>> {
  const current = await getCurrentUser();
  if (!current) {
    const requested = (await headers()).get(REQUEST_PATH_HEADER);
    redirect(loginRedirectPath(allowed, requested));
  }
  if (!hasRole(current, allowed)) redirect(DASHBOARD_PATH[current.user.role]);
  return current;
}
