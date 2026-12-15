// Every guardian action is admin only (PRD §2.2): a teacher, who sees the
// read-only list (T-17), is sent to their own dashboard before anything is
// read, written or stored. This runs the real requireRole with a mocked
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

// Any use of the database or the disk fails the test.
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
vi.mock("@/lib/uploads", () => ({
  checkImage: vi.fn(() => touched("checkImage")),
  storeFiles: vi.fn(() => touched("storeFiles")),
  createFileRow: vi.fn(() => touched("createFileRow")),
  removeStoredFiles: vi.fn(() => touched("removeStoredFiles")),
}));

const { auth } = await import("@/lib/auth");
const { redirect } = await import("next/navigation");
const actions = await import("@/features/students/guardians/actions");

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
  data.append("name", "ZZ Test Parent");
  data.append("phone", "000 111 0001");
  data.append("status", "ACTIVE");
  return data;
}

const CALLS = {
  createGuardian: () => actions.createGuardian(filledForm()),
  updateGuardian: () => actions.updateGuardian(1, filledForm()),
  deleteGuardian: () => actions.deleteGuardian(1),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("guardian actions refuse every role but admin", () => {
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
