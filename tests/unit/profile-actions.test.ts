// Update Password (PRD §3.5): Better Auth checks the current password, ends
// every session of the user and gives this browser a new one; a student who
// had the default password may open the other student pages again.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () =>
      new Headers({ "x-request-path": "/dashboard/profile/password" }),
  ),
  cookies: vi.fn(async () => ({ toString: (): string => "" })),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn(), changePassword: vi.fn() } },
}));
vi.mock("@/lib/db", () => ({
  prisma: { student: { findUnique: vi.fn(), updateMany: vi.fn() } },
}));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));

const { auth } = await import("@/lib/auth");
const { prisma } = await import("@/lib/db");
const { changePassword } = await import("@/features/profile/actions");

const INPUT = {
  currentPassword: "123456-old-pass",
  newPassword: "New-pass-2026",
  confirmPassword: "New-pass-2026",
};

function signIn(role: "admin" | "student", mustChange = false) {
  vi.mocked(auth.api.getSession).mockResolvedValue({
    session: {},
    user: { id: `u-${role}`, role, name: "Test User", email: "" },
  } as Awaited<ReturnType<typeof auth.api.getSession>>);
  vi.mocked(prisma.student.findUnique).mockResolvedValue(
    (role === "student" ? { mustChangePassword: mustChange } : null) as Awaited<
      ReturnType<typeof prisma.student.findUnique>
    >,
  );
}

describe("changePassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth.api.changePassword).mockResolvedValue(
      {} as Awaited<ReturnType<typeof auth.api.changePassword>>,
    );
  });

  it("ends the other sessions and clears the student's forced change", async () => {
    signIn("student", true);
    await expect(changePassword(INPUT)).resolves.toEqual({ ok: true });
    expect(auth.api.changePassword).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          currentPassword: INPUT.currentPassword,
          newPassword: INPUT.newPassword,
          revokeOtherSessions: true,
        },
      }),
    );
    expect(prisma.student.updateMany).toHaveBeenCalledWith({
      where: { userId: "u-student", mustChangePassword: true },
      data: { mustChangePassword: false },
    });
  });
});
