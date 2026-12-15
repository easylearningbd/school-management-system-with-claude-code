// Auth rules: roles, sign-in portals and post-login redirects (PRD §2-§3).
// Pure functions only, so they run anywhere (server, client, tests).

export const ROLES = ["admin", "teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return (
    typeof value === "string" && (ROLES as readonly string[]).includes(value)
  );
}

/**
 * A username (PRD §3.1; students only for now): 3–30 letters, digits, ".",
 * "_" or "-". Hyphens are allowed because admission numbers have them; the
 * Better Auth plugin's own default refuses them. Stored in lower case.
 */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;

export function isValidUsername(value: string): boolean {
  return (
    value.length >= USERNAME_MIN &&
    value.length <= USERNAME_MAX &&
    USERNAME_PATTERN.test(value)
  );
}

/** The two sign-in pages. Each accepts only its own roles. */
export const PORTALS = ["student", "staff"] as const;
export type Portal = (typeof PORTALS)[number];

/** Request header the sign-in forms send to name their portal. */
export const PORTAL_HEADER = "x-portal";

const PORTAL_ROLES: Record<Portal, readonly Role[]> = {
  student: ["student"],
  staff: ["admin", "teacher"],
};

export const LOGIN_PATH: Record<Portal, string> = {
  student: "/login",
  staff: "/admin/login",
};

export const DASHBOARD_PATH: Record<Role, string> = {
  admin: "/admin/dashboard",
  teacher: "/teacher/dashboard",
  student: "/dashboard",
};

/** The role chip in the top bar and the account menu. */
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  teacher: "Teacher",
  student: "Student",
};

export function parsePortal(value: string | null | undefined): Portal | null {
  return (PORTALS as readonly string[]).includes(value ?? "")
    ? (value as Portal)
    : null;
}

export function portalForRole(role: Role): Portal {
  return role === "student" ? "student" : "staff";
}

export function portalAllowsRole(portal: Portal, role: Role): boolean {
  return PORTAL_ROLES[portal].includes(role);
}

/** The Better Auth sign-in endpoints: email (both portals), username. */
const SIGN_IN_PATHS: readonly string[] = [
  "/sign-in/email",
  "/sign-in/username",
];

/**
 * Which roles may start a session through a Better Auth endpoint. Sign-up only
 * ever creates students; sign-in, by email or by username, needs a known
 * portal. A password change ends every session of the signed-in user and
 * starts a new one for that same user, so it crosses no portal and any role
 * may. Anything else (an unknown path, a missing portal) is denied.
 */
export function rolesAllowedToStartSession(
  path: string | undefined,
  portalHeader: string | null | undefined,
): readonly Role[] {
  if (path === "/sign-up/email") return PORTAL_ROLES.student;
  if (path !== undefined && SIGN_IN_PATHS.includes(path)) {
    const portal = parsePortal(portalHeader);
    return portal ? PORTAL_ROLES[portal] : [];
  }
  if (path === "/change-password") return ROLES;
  return [];
}

// Each role's protected area: the pages only that role may open.
const AREA_PREFIXES: Record<Role, readonly string[]> = {
  admin: ["/admin"],
  teacher: ["/teacher"],
  student: ["/dashboard"],
};

// Inside an area prefix, but public: never protected, never a return path.
const PUBLIC_IN_AREA: readonly string[] = [LOGIN_PATH.staff];

function isInArea(pathname: string, role: Role): boolean {
  return AREA_PREFIXES[role].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** The role whose protected area `pathname` is in, or null for a public page. */
export function areaForPath(pathname: string): Role | null {
  if (PUBLIC_IN_AREA.includes(pathname)) return null;
  return ROLES.find((role) => isInArea(pathname, role)) ?? null;
}

/**
 * Request header the proxy sets to the path being opened, so a server-side
 * redirect to the login page can bring the user back afterwards.
 */
export const REQUEST_PATH_HEADER = "x-request-path";

const BASE = "http://internal.invalid";

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * The page to open after signing in: `callbackUrl` when it is a same-site
 * path inside the user's own area, otherwise the user's dashboard.
 */
export function safeCallbackUrl(
  callbackUrl: string | null | undefined,
  role: Role,
): string {
  const fallback = DASHBOARD_PATH[role];
  if (!callbackUrl) return fallback;
  // Only "/path" forms. "//host" and "/\host" are read by browsers as another
  // host, and control characters (tabs, newlines) are dropped by URL parsers,
  // which can turn "/\t/host" into "//host".
  if (
    !callbackUrl.startsWith("/") ||
    callbackUrl.startsWith("//") ||
    callbackUrl.startsWith("/\\")
  ) {
    return fallback;
  }
  if (hasControlCharacter(callbackUrl)) return fallback;

  let url: URL;
  try {
    url = new URL(callbackUrl, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;

  // Check the normalised path ("/admin/../dashboard" is "/dashboard") and
  // return that same normalised form, so the page opened is the page checked.
  const path = url.pathname;
  if (!isInArea(path, role) || PUBLIC_IN_AREA.includes(path)) return fallback;
  return `${path}${url.search}${url.hash}`;
}

/**
 * Where to send a signed-out visitor of a page for `roles`: the login page of
 * that portal (staff roles sign in at the staff portal), with the requested
 * path as callbackUrl when it is a safe place to come back to.
 */
export function loginRedirectPath(
  roles: readonly [Role, ...Role[]],
  requestedPath: string | null | undefined,
): string {
  const portal = roles.some((role) => portalForRole(role) === "staff")
    ? "staff"
    : "student";
  const login = LOGIN_PATH[portal];
  const comesBack =
    requestedPath &&
    roles.some(
      (role) => safeCallbackUrl(requestedPath, role) === requestedPath,
    );
  return comesBack
    ? `${login}?callbackUrl=${encodeURIComponent(requestedPath)}`
    : login;
}
