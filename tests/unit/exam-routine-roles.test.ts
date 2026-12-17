// The Exam Routine editor actions are for admins and teachers (OQ-3): a
// student is sent to their own dashboard before anything is read or
// written. This runs the real requireRole with a mocked session, so it fails
// if an action forgets to call it. The student's own page reads through
// studentExamSheet with the session's user only (exam-routine-actions.test).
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
const actions = await import("@/features/routines/exam-routine/actions");

function signIn(role: "admin" | "teacher" | "student") {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const FORM = {
  classId: "1",
  sectionId: "1",
  examTypeId: "1",
  examDate: "2026-11-22",
  rows: [{ subjectId: "1", timeScheduleId: "1", classRoomId: "1" }],
};

const CALLS = {
  createExamRoutine: () => actions.createExamRoutine(FORM),
  updateExamRoutine: () => actions.updateExamRoutine(1, FORM),
  deleteExamRoutine: () => actions.deleteExamRoutine(1),
  getExamSheet: () =>
    actions.getExamSheet({ classId: 1, sectionId: 1, examTypeId: 1 }),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("exam routine actions refuse a student", () => {
  it.each(Object.entries(CALLS))(
    "%s sends a student to the student dashboard",
    async (_name, call) => {
      signIn("student");
      await expect(call()).rejects.toThrow("redirect /dashboard");
      expect(redirect).toHaveBeenCalledWith("/dashboard");
      expect(touched).not.toHaveBeenCalled();
    },
  );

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
