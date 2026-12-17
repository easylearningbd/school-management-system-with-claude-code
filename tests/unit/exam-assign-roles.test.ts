// The Exam Assign actions are for admins only (PRD §2.2): a teacher or a
// student is sent to their own dashboard before anything is read or written.
// This runs the real requireRole with a mocked session, so it fails if an
// action forgets to call it.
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
const actions = await import("@/features/examination/exam-assign/actions");

function signIn(role: "admin" | "teacher" | "student") {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const FORM = {
  examTypeIds: [1],
  classId: "1",
  sectionIds: [1],
  subjects: [{ subjectId: 1, parts: [{ title: "Written", mark: "100" }] }],
};

const CALLS = {
  createExamAssigns: () => actions.createExamAssigns(FORM),
  updateExamAssignParts: () =>
    actions.updateExamAssignParts(1, {
      parts: [{ title: "Written", mark: "100" }],
    }),
  deleteExamAssign: () => actions.deleteExamAssign(1),
  getAssignableSubjects: () =>
    actions.getAssignableSubjects({ classId: 1, sectionIds: [1] }),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("exam assign actions are the admin's", () => {
  it.each(
    Object.entries(CALLS).flatMap(([name, call]) => [
      ["teacher", "/teacher/dashboard", name, call] as const,
      ["student", "/dashboard", name, call] as const,
    ]),
  )("a %s is sent to %s by %s", async (role, home, _name, call) => {
    signIn(role);
    await expect(call()).rejects.toThrow(`redirect ${home}`);
    expect(redirect).toHaveBeenCalledWith(home);
    expect(touched).not.toHaveBeenCalled();
  });

  it("refuses a visitor without a session", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    for (const call of Object.values(CALLS)) {
      await expect(call()).rejects.toThrow(/^redirect /);
    }
    expect(touched).not.toHaveBeenCalled();
  });

  it("lists exactly the module's actions", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort());
  });
});
