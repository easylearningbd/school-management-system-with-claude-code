import { describe, expect, it } from "vitest";
import {
  areaForPath,
  DASHBOARD_PATH,
  isRole,
  LOGIN_PATH,
  loginRedirectPath,
  parsePortal,
  portalAllowsRole,
  portalForRole,
  ROLES,
  rolesAllowedToStartSession,
  safeCallbackUrl,
} from "@/features/auth/rules";

describe("roles", () => {
  it.each(["admin", "teacher", "student"])("%s is a role", (value) => {
    expect(isRole(value)).toBe(true);
  });

  it.each(["Admin", "STUDENT", "superadmin", "guardian", "", null, 1, {}])(
    "%j is not a role",
    (value) => {
      expect(isRole(value)).toBe(false);
    },
  );
});

describe("role → dashboard and login page", () => {
  it("each role has its own dashboard", () => {
    expect(DASHBOARD_PATH).toEqual({
      admin: "/admin/dashboard",
      teacher: "/teacher/dashboard",
      student: "/dashboard",
    });
  });

  it("students sign in at /login, staff at /admin/login", () => {
    expect(LOGIN_PATH).toEqual({ student: "/login", staff: "/admin/login" });
    expect(portalForRole("student")).toBe("student");
    expect(portalForRole("teacher")).toBe("staff");
    expect(portalForRole("admin")).toBe("staff");
  });

  it.each(ROLES)("the %s dashboard is in the %s area", (role) => {
    expect(areaForPath(DASHBOARD_PATH[role])).toBe(role);
  });
});

describe("portals", () => {
  it.each([
    ["student", "student", true],
    ["student", "teacher", false],
    ["student", "admin", false],
    ["staff", "student", false],
    ["staff", "teacher", true],
    ["staff", "admin", true],
  ] as const)("the %s portal accepts %s: %s", (portal, role, allowed) => {
    expect(portalAllowsRole(portal, role)).toBe(allowed);
  });

  it("parses only the two known portal names", () => {
    expect(parsePortal("student")).toBe("student");
    expect(parsePortal("staff")).toBe("staff");
    for (const value of [
      "admin",
      "teacher",
      "Staff",
      "",
      " staff",
      null,
      undefined,
    ]) {
      expect(parsePortal(value)).toBeNull();
    }
  });
});

describe("rolesAllowedToStartSession", () => {
  it("sign-up only ever creates students, whatever portal is claimed", () => {
    for (const portal of [null, "student", "staff", "admin"]) {
      expect(rolesAllowedToStartSession("/sign-up/email", portal)).toEqual([
        "student",
      ]);
    }
  });

  it("sign-in admits only the roles of the portal used", () => {
    expect(rolesAllowedToStartSession("/sign-in/email", "student")).toEqual([
      "student",
    ]);
    expect(rolesAllowedToStartSession("/sign-in/email", "staff")).toEqual([
      "admin",
      "teacher",
    ]);
  });

  it("sign-in without a known portal admits nobody", () => {
    for (const portal of [null, undefined, "", "admin", "STAFF"]) {
      expect(rolesAllowedToStartSession("/sign-in/email", portal)).toEqual([]);
    }
  });

  it("a password change renews the signed-in user's session, for any role", () => {
    for (const portal of [null, "student", "staff"]) {
      expect(rolesAllowedToStartSession("/change-password", portal)).toEqual([
        "admin",
        "teacher",
        "student",
      ]);
    }
  });

  it("username sign-in follows the portal, exactly like email sign-in", () => {
    expect(rolesAllowedToStartSession("/sign-in/username", "student")).toEqual([
      "student",
    ]);
    expect(rolesAllowedToStartSession("/sign-in/username", "staff")).toEqual([
      "admin",
      "teacher",
    ]);
    for (const portal of [null, undefined, "", "admin", "STUDENT"]) {
      expect(rolesAllowedToStartSession("/sign-in/username", portal)).toEqual(
        [],
      );
    }
  });

  it("any other endpoint admits nobody", () => {
    for (const path of [
      undefined,
      "",
      "/sign-in/social",
      "/sign-in/username/",
      "/is-username-available",
      "/update-user",
      "/sign-in/email/",
    ]) {
      expect(rolesAllowedToStartSession(path, "staff")).toEqual([]);
    }
  });
});

describe("areaForPath", () => {
  it.each([
    ["/dashboard", "student"],
    ["/dashboard/homework", "student"],
    ["/teacher", "teacher"],
    ["/teacher/dashboard", "teacher"],
    ["/admin", "admin"],
    ["/admin/dashboard", "admin"],
    ["/admin/students/new", "admin"],
  ])("%s belongs to %s", (path, role) => {
    expect(areaForPath(path)).toBe(role);
  });

  it.each([
    "/",
    "/login",
    "/register",
    "/admin/login",
    "/dashboardx",
    "/administrator",
    "/teachers",
    "/api/auth/get-session",
  ])("%s is public", (path) => {
    expect(areaForPath(path)).toBeNull();
  });
});

describe("safeCallbackUrl", () => {
  it.each(ROLES)("no callbackUrl: the %s dashboard", (role) => {
    for (const value of [null, undefined, ""]) {
      expect(safeCallbackUrl(value, role)).toBe(DASHBOARD_PATH[role]);
    }
  });

  it.each([
    ["student", "/dashboard"],
    ["student", "/dashboard/homework?week=2#today"],
    ["teacher", "/teacher"],
    ["teacher", "/teacher/dashboard"],
    ["admin", "/admin"],
    ["admin", "/admin/dashboard?tab=fees#chart"],
    ["admin", "/admin/students/new"],
  ] as const)("%s may return to %s", (role, path) => {
    expect(safeCallbackUrl(path, role)).toBe(path);
  });

  it.each([
    ["student", "/admin/dashboard"],
    ["student", "/teacher/dashboard"],
    ["teacher", "/admin/dashboard"],
    ["teacher", "/dashboard"],
    ["admin", "/teacher/dashboard"],
    ["admin", "/dashboard"],
  ] as const)("%s never lands in another area (%s)", (role, path) => {
    expect(safeCallbackUrl(path, role)).toBe(DASHBOARD_PATH[role]);
  });

  it.each(["/", "/login", "/register", "/admin/login", "/admin/login?x=1"])(
    "a public page (%s) is not a return path",
    (path) => {
      expect(safeCallbackUrl(path, "admin")).toBe("/admin/dashboard");
    },
  );

  it.each([
    "https://evil.example/admin/dashboard",
    "http://localhost:3000/admin/dashboard",
    "//evil.example/admin/dashboard",
    "/\\evil.example/admin/dashboard",
    "\\\\evil.example/admin/dashboard",
    "javascript:alert(1)",
    "admin/dashboard",
    "/\t/evil.example/admin",
    "/admin/dashboard\n",
    "/admin/dashboard\u0000",
    "/admin/dashboard\u007f",
  ])("rejects %j", (value) => {
    expect(safeCallbackUrl(value, "admin")).toBe("/admin/dashboard");
  });

  it("segments must match: /administrator is not /admin", () => {
    expect(safeCallbackUrl("/administrator", "admin")).toBe("/admin/dashboard");
    expect(safeCallbackUrl("/dashboardx", "student")).toBe("/dashboard");
  });

  it("checks the normalised path, and returns that same path", () => {
    expect(safeCallbackUrl("/admin/../dashboard", "admin")).toBe(
      "/admin/dashboard",
    );
    expect(safeCallbackUrl("/admin/../dashboard", "student")).toBe(
      "/dashboard",
    );
    expect(safeCallbackUrl("/admin/%2e%2e/dashboard", "admin")).toBe(
      "/admin/dashboard",
    );
    expect(safeCallbackUrl("/admin\\..\\teacher", "admin")).toBe(
      "/admin/dashboard",
    );
    expect(safeCallbackUrl("/admin/./students", "admin")).toBe(
      "/admin/students",
    );
  });

  it("an encoded slash does not split a segment", () => {
    expect(safeCallbackUrl("/dashboard%2F..%2Fadmin", "student")).toBe(
      "/dashboard",
    );
  });
});

describe("loginRedirectPath", () => {
  it("sends students to the student login with a way back", () => {
    expect(loginRedirectPath(["student"], "/dashboard")).toBe(
      "/login?callbackUrl=%2Fdashboard",
    );
  });

  it("sends teachers and admins to the staff login", () => {
    expect(loginRedirectPath(["teacher"], "/teacher/dashboard")).toBe(
      "/admin/login?callbackUrl=%2Fteacher%2Fdashboard",
    );
    expect(loginRedirectPath(["admin"], "/admin/dashboard?tab=2")).toBe(
      "/admin/login?callbackUrl=%2Fadmin%2Fdashboard%3Ftab%3D2",
    );
  });

  it("any staff role among the allowed ones means the staff login", () => {
    expect(loginRedirectPath(["student", "teacher"], "/dashboard")).toBe(
      "/admin/login?callbackUrl=%2Fdashboard",
    );
  });

  it("drops a requested path that is not a safe return path", () => {
    for (const requested of [
      null,
      undefined,
      "",
      "//evil.example/admin",
      "https://evil.example/admin",
      "/admin/../dashboard",
      "/admin/login",
      "/dashboard",
      "/teacher/dashboard",
    ]) {
      expect(loginRedirectPath(["admin"], requested)).toBe("/admin/login");
    }
  });
});
