// Every marks grade action is admin only (PRD §2.2, A-19, A-20): a teacher or a
// student is sent to their own dashboard before anything is read or
// written. This runs the real requireRole with a mocked session, so it fails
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

// Any use of the database fails the test. A table can be looked up (the
// actions module keeps prisma when it loads); calling any of its methods
// is a use.
const touched = vi.fn();
function forbiddenTable(table: string): object {
  return new Proxy(
    {},
    {
      get: (_target, method) => () => {
        touched(`${table}.${String(method)}`);
        throw new Error(`prisma.${table}.${String(method)} used`);
      },
    },
  );
}
const forbidden = new Proxy(
  {},
  { get: (_target, property) => forbiddenTable(String(property)) },
);
vi.mock("@/lib/db", () => ({ prisma: forbidden }));

const { auth } = await import("@/lib/auth");
const { redirect } = await import("next/navigation");
const actions = await import("@/features/examination/marks-grades/actions");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role) {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const FORM = {
  name: "ZZ1",
  point: "4.00",
  percentFrom: "75",
  percentUpto: "85",
  remarks: "",
  status: "INACTIVE",
};

const CALLS = {
  createMarksGrade: () => actions.createMarksGrade(FORM),
  updateMarksGrade: () => actions.updateMarksGrade(1, FORM),
  deleteMarksGrade: () => actions.deleteMarksGrade(1),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("marks grade actions refuse every role but admin", () => {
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
