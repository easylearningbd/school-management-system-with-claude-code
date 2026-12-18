// The Marks Register actions are for admins and teachers (OQ-3): a student
// is sent to their own dashboard before anything is read or written; an
// admin and a teacher get past the role check (here they stop at "no
// working session", still without touching the database). This runs the
// real requireRole with a mocked session, so it fails if an action forgets
// to call it.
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
// A teacher's default-password check reads the database; not here.
vi.mock("@/lib/account-status", () => ({
  mustReplacePassword: vi.fn(async () => false),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => null),
}));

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
const { SESSION_MESSAGES } = await import("@/features/academic-session/rules");
const actions = await import("@/features/examination/marks-register/actions");

function signIn(role: "admin" | "teacher" | "student") {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const ROW = {
  studentId: 1,
  absent: false,
  marks: [{ partId: 1, mark: "60" }],
};

const CALLS = {
  getMarksExamTypes: () =>
    actions.getMarksExamTypes({ classId: 1, sectionId: 1 }),
  getMarksSubjects: () =>
    actions.getMarksSubjects({ classId: 1, sectionId: 1, examTypeId: 1 }),
  getMarksGrid: () => actions.getMarksGrid(1),
  getMarksRegisterView: () => actions.getMarksRegisterView(1),
  createMarksRegister: () =>
    actions.createMarksRegister({
      classId: "1",
      sectionId: "1",
      examTypeId: "1",
      examAssignId: "1",
      rows: [ROW],
    }),
  updateMarksRegister: () =>
    actions.updateMarksRegister(1, {
      updatedAt: "2026-12-18T05:00:00.000Z",
      rows: [ROW],
    }),
  deleteMarksRegister: () => actions.deleteMarksRegister(1),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("marks register actions are the admin's and the teacher's", () => {
  it.each(Object.entries(CALLS))(
    "a student is sent to /dashboard by %s",
    async (_name, call) => {
      signIn("student");
      await expect(call()).rejects.toThrow("redirect /dashboard");
      expect(redirect).toHaveBeenCalledWith("/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it.each(
    Object.entries(CALLS).flatMap(([name, call]) => [
      ["admin", name, call] as const,
      ["teacher", name, call] as const,
    ]),
  )("a %s gets past the role check of %s", async (role, _name, call) => {
    signIn(role);
    await expect(call()).resolves.toMatchObject({
      ok: false,
      error: SESSION_MESSAGES.none,
    });
    expect(redirect).not.toHaveBeenCalled();
    expect(touched).not.toHaveBeenCalled();
  });

  it("refuses a visitor without a session", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    await expect(actions.deleteMarksRegister(1)).rejects.toThrow(
      /redirect \/admin\/login/,
    );
    expect(touched).not.toHaveBeenCalled();
  });

  it("lists exactly the module's actions", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort());
  });
});
