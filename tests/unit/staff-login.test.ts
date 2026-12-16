// Staff login rules (A-48, OQ-23): an inactive staff member can't sign in
// (BR-P6), a teacher given the default password must change it first (PRD
// §3.5), and a teacher with a staff record can't change their name, phone
// or date of birth on My Profile (T-16).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(),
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
const db = vi.hoisted(() => ({
  student: { findUnique: vi.fn(), updateMany: vi.fn() },
  staff: { findUnique: vi.fn(), updateMany: vi.fn() },
  user: { update: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));

const { headers } = await import("next/headers");
const { auth } = await import("@/lib/auth");
const { hasStaffRecord, isInactiveAccount, mustReplacePassword } =
  await import("@/lib/account-status");
const { requireRole } = await import("@/lib/permissions");
const { changePassword, updateProfile } =
  await import("@/features/profile/actions");
const { PROFILE_MESSAGES } = await import("@/features/profile/messages");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role) {
  vi.mocked(auth.api.getSession).mockResolvedValue({
    session: {},
    user: { id: `u-${role}`, role, name: "Test User", email: "" },
  } as Awaited<ReturnType<typeof auth.api.getSession>>);
}

function opening(path: string) {
  vi.mocked(headers).mockResolvedValue(new Headers({ "x-request-path": path }));
}

/** The teacher's staff row: null for a teacher made by the seed. */
function staffRow(
  row: { status?: "ACTIVE" | "INACTIVE"; mustChangePassword?: boolean } | null,
) {
  db.staff.findUnique.mockResolvedValue(
    row === null
      ? null
      : { id: 4, status: "ACTIVE", mustChangePassword: false, ...row },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  db.student.findUnique.mockResolvedValue(null);
  staffRow(null);
});

describe("isInactiveAccount (the sign-in hook, BR-P6)", () => {
  it("refuses a teacher whose staff row is Inactive", async () => {
    staffRow({ status: "INACTIVE" });
    await expect(isInactiveAccount("u-teacher", "teacher")).resolves.toBe(true);
    expect(db.staff.findUnique).toHaveBeenCalledWith({
      where: { userId: "u-teacher" },
      select: { status: true, mustChangePassword: true },
    });
  });

  it("lets an active staff member in, and a teacher without a staff row", async () => {
    staffRow({ status: "ACTIVE" });
    await expect(isInactiveAccount("u-teacher", "teacher")).resolves.toBe(
      false,
    );
    staffRow(null);
    await expect(isInactiveAccount("u-teacher", "teacher")).resolves.toBe(
      false,
    );
  });

  it("still refuses an inactive student", async () => {
    db.student.findUnique.mockResolvedValue({
      status: "INACTIVE",
      mustChangePassword: false,
    });
    await expect(isInactiveAccount("u-student", "student")).resolves.toBe(true);
    expect(db.staff.findUnique).not.toHaveBeenCalled();
  });

  it("never asks about an admin", async () => {
    await expect(isInactiveAccount("u-admin", "admin")).resolves.toBe(false);
    expect(db.staff.findUnique).not.toHaveBeenCalled();
    expect(db.student.findUnique).not.toHaveBeenCalled();
  });
});

describe("the teacher's default password (PRD §3.5)", () => {
  const PASSWORD = "/teacher/profile/password";

  it("reads the staff row's flag", async () => {
    staffRow({ mustChangePassword: true });
    await expect(mustReplacePassword("u-teacher", "teacher")).resolves.toBe(
      true,
    );
    staffRow(null);
    await expect(mustReplacePassword("u-teacher", "teacher")).resolves.toBe(
      false,
    );
  });

  it("sends the teacher from any other page to Update Password", async () => {
    signIn("teacher");
    staffRow({ mustChangePassword: true });
    for (const path of [
      "/teacher/dashboard",
      "/teacher/profile",
      "/teacher/students?q=x",
    ]) {
      opening(path);
      await expect(requireRole("teacher")).rejects.toThrow(
        `redirect:${PASSWORD}`,
      );
    }
  });

  it("lets the password page (and its action) through", async () => {
    signIn("teacher");
    staffRow({ mustChangePassword: true });
    opening(PASSWORD);
    await expect(requireRole("teacher")).resolves.toMatchObject({
      user: { id: "u-teacher" },
    });
  });

  it("leaves other teachers alone, with or without a staff row", async () => {
    signIn("teacher");
    opening("/teacher/dashboard");
    for (const row of [{ mustChangePassword: false }, null]) {
      staffRow(row);
      await expect(requireRole("teacher")).resolves.toBeTruthy();
    }
  });

  it("clears the flag once the teacher chooses their own password", async () => {
    signIn("teacher");
    opening(PASSWORD);
    staffRow({ mustChangePassword: true });
    vi.mocked(auth.api.changePassword).mockResolvedValue(
      {} as Awaited<ReturnType<typeof auth.api.changePassword>>,
    );
    await expect(
      changePassword({
        currentPassword: "123456",
        newPassword: "New-pass-2026",
        confirmPassword: "New-pass-2026",
      }),
    ).resolves.toEqual({ ok: true });
    expect(db.staff.updateMany).toHaveBeenCalledWith({
      where: { userId: "u-teacher", mustChangePassword: true },
      data: { mustChangePassword: false },
    });
    expect(db.student.updateMany).not.toHaveBeenCalled();
  });
});

describe("updateProfile for a teacher with a staff record (T-16)", () => {
  const INPUT = { name: "New Name", phone: "+1 555 0100", dateOfBirth: "" };

  it("refuses name, phone and date of birth: the school office keeps them", async () => {
    signIn("teacher");
    opening("/teacher/profile");
    staffRow({});
    await expect(updateProfile(INPUT)).resolves.toEqual({
      ok: false,
      error: PROFILE_MESSAGES.managedByOfficeRefused,
    });
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("refuses even a request without any field", async () => {
    signIn("teacher");
    opening("/teacher/profile");
    staffRow({});
    await expect(updateProfile({})).resolves.toMatchObject({ ok: false });
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("still saves for a teacher without a staff row, and for an admin", async () => {
    for (const role of ["teacher", "admin"] as const) {
      signIn(role);
      opening(`/${role}/profile`);
      staffRow(null);
      await expect(updateProfile(INPUT)).resolves.toEqual({ ok: true });
      expect(db.user.update).toHaveBeenLastCalledWith({
        where: { id: `u-${role}` },
        data: { name: "New Name", phone: "+1 555 0100", dateOfBirth: null },
      });
    }
  });

  it("asks only about teachers", async () => {
    await expect(hasStaffRecord("u-admin", "admin")).resolves.toBe(false);
    await expect(hasStaffRecord("u-student", "student")).resolves.toBe(false);
    expect(db.staff.findUnique).not.toHaveBeenCalled();
    staffRow({});
    await expect(hasStaffRecord("u-teacher", "teacher")).resolves.toBe(true);
  });

  it("says what the profile page shows", () => {
    expect(PROFILE_MESSAGES.managedByOffice).toBe(
      "Managed by the school office",
    );
  });
});
