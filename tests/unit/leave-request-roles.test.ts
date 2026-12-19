// Every Request Log action is admin only (PRD §2.2, A-41/A-42; OQ-22:
// teachers have no leave pages), and the student's own leave actions are
// students only (S-07/S-08): any other role is sent to their own dashboard
// before anything is read or written. This runs the real requireRole with a mocked session, so it fails
// if an action forgets to call it.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ toString: (): string => "" })),
}));
// redirect() ends the request by throwing; so does this stand-in.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect ${path}`);
  }),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));

// Any use of the database fails the test.
const touched = vi.fn();
const forbidden = new Proxy(
  {},
  {
    get: (_target, property) => {
      touched(String(property));
      throw new Error(`prisma.${String(property)} used`);
    },
  },
);
vi.mock("@/lib/db", () => ({ prisma: forbidden }));

const { auth } = await import("@/lib/auth");
const { redirect } = await import("next/navigation");
const actions = await import("@/features/leave/requests/actions");
const mine = await import("@/features/leave/student-leave/actions");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role) {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const FORM = new FormData();
FORM.append("leaveTypeId", "1");

const CALLS = {
  createLeaveRequest: () => actions.createLeaveRequest(FORM),
  updateLeaveRequest: () => actions.updateLeaveRequest(1, FORM),
  deleteLeaveRequest: () => actions.deleteLeaveRequest(1),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("leave request actions refuse every role but admin", () => {
  it.each(Object.entries(CALLS))(
    "%s sends a teacher to the teacher dashboard",
    async (_name, call) => {
      signIn("teacher");
      await expect(call()).rejects.toThrow("redirect /teacher/dashboard");
      expect(redirect).toHaveBeenCalledWith("/teacher/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it.each(Object.entries(CALLS))(
    "%s sends a student to the student dashboard",
    async (_name, call) => {
      signIn("student");
      await expect(call()).rejects.toThrow("redirect /dashboard");
      expect(redirect).toHaveBeenCalledWith("/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it("lists exactly the module's actions", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort());
  });
});

const MY_CALLS = {
  createMyLeaveRequest: () => mine.createMyLeaveRequest(FORM),
  updateMyLeaveRequest: () => mine.updateMyLeaveRequest(1, FORM),
  deleteMyLeaveRequest: () => mine.deleteMyLeaveRequest(1),
};

describe("the student's own leave actions refuse every role but student", () => {
  it.each(Object.entries(MY_CALLS))(
    "%s sends an admin to the admin dashboard",
    async (_name, call) => {
      signIn("admin");
      await expect(call()).rejects.toThrow("redirect /admin/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it.each(Object.entries(MY_CALLS))(
    "%s sends a teacher to the teacher dashboard",
    async (_name, call) => {
      signIn("teacher");
      await expect(call()).rejects.toThrow("redirect /teacher/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it("lists exactly the module's actions", () => {
    expect(Object.keys(mine).sort()).toEqual(Object.keys(MY_CALLS).sort());
  });
});
