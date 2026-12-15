// Every student action is admin only (PRD §2.2): a teacher, who sees the
// read-only list and details (T-02, T-18), is sent to their own dashboard
// before anything is read, written, hashed or stored. This runs the real
// requireRole with a mocked session, so it fails if an action forgets it.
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

// Any use of the database, the password hasher, the working session or the
// disk fails the test.
const touched = vi.fn();
function forbiddenProxy(name: string): object {
  return new Proxy(
    {},
    {
      get: (_target, property) => {
        touched(`${name}.${String(property)}`);
        throw new Error(`${name}.${String(property)} used`);
      },
    },
  );
}
vi.mock("@/lib/db", () => ({ prisma: forbiddenProxy("prisma") }));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: { getSession: vi.fn() },
    get $context() {
      touched("auth.$context");
      throw new Error("auth.$context used");
    },
  },
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(() => touched("getWorkingSession")),
}));
vi.mock("@/lib/uploads", () => ({
  checkImage: vi.fn(() => touched("checkImage")),
  checkDocument: vi.fn(() => touched("checkDocument")),
  storeFiles: vi.fn(() => touched("storeFiles")),
  createFileRow: vi.fn(() => touched("createFileRow")),
  removeStoredFiles: vi.fn(() => touched("removeStoredFiles")),
}));

const { auth } = await import("@/lib/auth");
const { redirect } = await import("next/navigation");
const actions = await import("@/features/students/students/actions");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role) {
  const session = { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

function filledForm(): FormData {
  const data = new FormData();
  data.append("admissionNo", "ZZT-001");
  data.append("rollNo", "1");
  data.append("firstName", "ZZ");
  data.append("lastName", "Test");
  data.append("dateOfBirth", "2015-01-01");
  data.append("admissionDate", "2026-01-01");
  data.append("classId", "1");
  data.append("sectionId", "1");
  data.append("guardianId", "1");
  data.append("status", "ACTIVE");
  data.append("passwordMode", "DEFAULT");
  return data;
}

const CALLS = {
  createStudent: () => actions.createStudent(filledForm()),
  updateStudent: () => actions.updateStudent(1, filledForm()),
  deleteStudent: () => actions.deleteStudent(1),
  loadSiblings: () => actions.loadSiblings(1, null),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("student actions refuse every role but admin", () => {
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
      expect(touched).not.toHaveBeenCalled();
    },
  );

  it("lists exactly the module's actions", () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort());
  });
});
