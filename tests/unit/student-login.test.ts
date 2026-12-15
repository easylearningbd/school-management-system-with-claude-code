// Student login by email or username (PRD §3.1, §3.2, OQ-24), the inactive
// student's answer (BR-P6) and the first-login password change (PRD §3.5).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: vi.fn(),
  cookies: vi.fn(async () => ({ toString: (): string => "" })),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock("@/lib/db", () => ({
  prisma: { student: { findUnique: vi.fn() } },
}));
vi.mock("@/components/layout/dashboard-shell", () => ({
  DashboardShell: ({ children }: { children: unknown }) => children,
}));

const { cookies, headers } = await import("next/headers");
const { auth } = await import("@/lib/auth");
const { prisma } = await import("@/lib/db");
const { redirect } = await import("next/navigation");
const { requireAreaRole, requireRole } = await import("@/lib/permissions");
const { default: StudentLayout } = await import("@/app/(student)/layout");
const { isValidUsername, USERNAME_MAX } = await import("@/features/auth/rules");
const { isEmailIdentifier, studentLoginSchema, usernameLoginSchema } =
  await import("@/features/auth/schemas");
const { ACCOUNT_INACTIVE_CODE, AUTH_MESSAGES, signInProblem } =
  await import("@/features/auth/messages");

describe("isValidUsername", () => {
  it("takes 3-30 letters, digits, dots, underscores and hyphens", () => {
    for (const name of ["zzt-001", "ZZT-001", "a.b_c", "abc", "x".repeat(30)]) {
      expect(isValidUsername(name)).toBe(true);
    }
  });

  it("refuses short, long and other characters", () => {
    for (const name of [
      "",
      "ab",
      "x".repeat(USERNAME_MAX + 1),
      "zz t",
      "a@b",
      "zzt/001",
      "ünï",
    ]) {
      expect(isValidUsername(name)).toBe(false);
    }
  });
});

describe("the student login field", () => {
  const values = (email: string) => ({ email, password: "x" });

  it("takes an email or a username", () => {
    expect(studentLoginSchema.safeParse(values("a@b.co")).success).toBe(true);
    expect(studentLoginSchema.safeParse(values(" zzt-001 ")).data?.email).toBe(
      "zzt-001",
    );
  });

  it("asks for a value, and for a real email when it has an @", () => {
    expect(
      studentLoginSchema.safeParse(values("  ")).error?.issues[0]?.message,
    ).toBe("Enter your email or username");
    expect(
      studentLoginSchema.safeParse(values("nafisa@")).error?.issues[0]?.message,
    ).toBe("Enter a valid email address");
  });

  it("is an email only with an @", () => {
    expect(isEmailIdentifier("a@b.co")).toBe(true);
    expect(isEmailIdentifier("zzt-001")).toBe(false);
  });
});

describe("the username sign-in body", () => {
  it("takes a valid username and a password", () => {
    expect(
      usernameLoginSchema.safeParse({ username: "zzt-001", password: "1" })
        .success,
    ).toBe(true);
  });

  it("refuses a username that can't exist, as a wrong one", () => {
    const parsed = usernameLoginSchema.safeParse({
      username: "a b",
      password: "1",
    });
    expect(parsed.error?.issues[0]?.message).toBe(
      "Invalid username or password",
    );
  });

  it("needs both fields", () => {
    expect(usernameLoginSchema.safeParse({ username: "zzt-001" }).success).toBe(
      false,
    );
    expect(usernameLoginSchema.safeParse({ password: "1" }).success).toBe(
      false,
    );
  });
});

describe("signInProblem", () => {
  it("names an inactive account by its code", () => {
    expect(
      signInProblem({
        status: 403,
        code: ACCOUNT_INACTIVE_CODE,
        message: AUTH_MESSAGES.accountInactive,
      }),
    ).toBe("account-inactive");
  });

  it("says exactly what BR-P6 asks", () => {
    expect(AUTH_MESSAGES.accountInactive).toBe(
      "Your account is inactive. Please contact the school office.",
    );
  });
});

describe("requireRole and the default password", () => {
  const PASSWORD = "/dashboard/profile/password";

  function signIn(role: "admin" | "student") {
    vi.mocked(auth.api.getSession).mockResolvedValue({
      session: {},
      user: { id: `u-${role}`, role, name: "Test User", email: "" },
    } as Awaited<ReturnType<typeof auth.api.getSession>>);
  }

  function opening(path: string | null) {
    vi.mocked(headers).mockResolvedValue(
      new Headers(path === null ? {} : { "x-request-path": path }),
    );
  }

  function mustChange(value: boolean | null) {
    vi.mocked(prisma.student.findUnique).mockResolvedValue(
      (value === null ? null : { mustChangePassword: value }) as Awaited<
        ReturnType<typeof prisma.student.findUnique>
      >,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the student from any other page to Update Password", async () => {
    signIn("student");
    mustChange(true);
    for (const path of ["/dashboard", "/dashboard/profile?edit=1", null]) {
      opening(path);
      await expect(requireRole("student")).rejects.toThrow(
        `redirect:${PASSWORD}`,
      );
    }
  });

  it("lets the password page (and its action) through", async () => {
    signIn("student");
    mustChange(true);
    opening(PASSWORD);
    await expect(requireRole("student")).resolves.toMatchObject({
      user: { id: "u-student" },
    });
  });

  it("leaves other students alone, with or without a student record", async () => {
    signIn("student");
    opening("/dashboard");
    for (const value of [false, null]) {
      mustChange(value);
      await expect(requireRole("student")).resolves.toBeTruthy();
    }
  });

  it("never asks about staff", async () => {
    signIn("admin");
    opening("/admin/dashboard");
    await expect(requireRole("admin")).resolves.toBeTruthy();
    expect(prisma.student.findUnique).not.toHaveBeenCalled();
  });

  // A layout is kept on the browser between its pages, a redirect included:
  // the student layout redirecting to Update Password made that page loop.
  it("leaves the redirect to the pages: the area layout lets the student in", async () => {
    signIn("student");
    mustChange(true);
    opening("/dashboard");
    await expect(requireAreaRole("student")).resolves.toMatchObject({
      user: { id: "u-student" },
    });
    await expect(
      StudentLayout({
        children: "page",
        params: Promise.resolve({}),
      }),
    ).resolves.toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
    expect(prisma.student.findUnique).not.toHaveBeenCalled();
  });

  // After Update Password the page is rendered again in the same request;
  // only cookies() has the new session there, the Cookie header the old one.
  it("asks Better Auth with the cookies the request has now", async () => {
    signIn("student");
    mustChange(false);
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        "x-request-path": "/dashboard",
        cookie: "better-auth.session_token=ended",
      }),
    );
    vi.mocked(cookies).mockResolvedValueOnce({
      toString: () => "better-auth.session_token=new",
    } as unknown as Awaited<ReturnType<typeof cookies>>);
    await expect(requireRole("student")).resolves.toBeTruthy();
    const asked = new Headers(
      vi.mocked(auth.api.getSession).mock.calls[0]?.[0]?.headers,
    );
    expect(asked.get("cookie")).toBe("better-auth.session_token=new");
    expect(asked.get("x-request-path")).toBe("/dashboard");
  });

  it("still keeps other roles and signed-out visitors out of the area layout", async () => {
    signIn("admin");
    opening("/dashboard");
    await expect(requireAreaRole("student")).rejects.toThrow(
      "redirect:/admin/dashboard",
    );
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    await expect(requireAreaRole("student")).rejects.toThrow("redirect:/login");
  });
});
