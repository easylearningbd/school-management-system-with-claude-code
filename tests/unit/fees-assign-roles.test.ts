// Every Fees Assign action is admin only (PRD §2.2): a teacher or a student
// is sent to their own dashboard before anything is read or written, the
// working session included. This runs the real requireRole with a mocked
// session, so it fails if an action forgets to call it.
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
const actions = await import("@/features/fees/assign/actions");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role) {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const FORM = {
  feesGroupId: "1",
  classId: "1",
  sectionId: "1",
  gender: "",
  studentCategoryId: "",
  feesMasterIds: [1],
  studentIds: [1],
};

const CALLS = {
  getFeesAssignStudents: () =>
    actions.getFeesAssignStudents({ classId: "1", sectionId: "1" }),
  getFeesAssignView: () => actions.getFeesAssignView(1),
  saveFeesAssign: () => actions.saveFeesAssign(null, FORM),
  deleteFeesAssign: () => actions.deleteFeesAssign(1),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("fees assign actions refuse every role but admin", () => {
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

  it("an edit is refused too", async () => {
    signIn("teacher");
    await expect(actions.saveFeesAssign(1, FORM)).rejects.toThrow(
      "redirect /teacher/dashboard",
    );
    expect(touched).not.toHaveBeenCalled();
  });

  it("lists exactly the module's actions", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort());
  });
});
