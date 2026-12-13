// Proxy: a quick redirect to the login page for visitors of a protected area
// who have no session cookie at all. It only looks at whether the cookie is
// present, so it is not a security check: every protected layout and page
// verifies the session and role on the server with requireRole().
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import {
  areaForPath,
  loginRedirectPath,
  REQUEST_PATH_HEADER,
} from "@/features/auth/rules";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requested = `${pathname}${search}`;
  const area = areaForPath(pathname);

  if (area && !getSessionCookie(request)) {
    const target = loginRedirectPath([area], requested);
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Always overwrite the header, so a value sent by the browser is never used.
  const headers = new Headers(request.headers);
  headers.set(REQUEST_PATH_HEADER, requested);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/dashboard/:path*", "/teacher/:path*", "/admin/:path*"],
};
