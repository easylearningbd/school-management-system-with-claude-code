// A-35 is admin only (PRD §2.2): its actions send anyone else away before
// the database is read or written (the real requireRole with a mocked
// session), and GET /api/admission-files/[id] answers 401 signed out, 403
// for a teacher or student, 404 for an unknown id, and serves the stored
// type with nosniff and private caching to an admin: photos inline, the
// document as a download with its original name.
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
vi.mock("@/features/admission/applications/queries", () => ({
  findAdmissionFile: vi.fn(),
}));
vi.mock("@/lib/uploads", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/uploads")>();
  return { ...actual, readStoredFile: vi.fn() };
});

const { auth } = await import("@/lib/auth");
const { redirect } = await import("next/navigation");
const queries = await import("@/features/admission/applications/queries");
const uploads = await import("@/lib/uploads");
const actions = await import("@/features/admission/applications/actions");
const { GET } = await import("@/app/api/admission-files/[id]/route");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role | null) {
  const session =
    role === null ? null : { session: {}, user: { id: `u-${role}`, role } };
  // Only user.role is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

const CALLS = {
  changeOnlineAdmissionStatus: () =>
    actions.changeOnlineAdmissionStatus({ id: 1, status: "APPROVED" }),
  deleteOnlineAdmission: () => actions.deleteOnlineAdmission(1),
};

describe("A-35 actions refuse every role but admin", () => {
  it.each(Object.entries(CALLS))(
    "%s sends a signed-out visitor to the staff login",
    async (_name, call) => {
      signIn(null);
      await expect(call()).rejects.toThrow("redirect /admin/login");
      expect(touched).not.toHaveBeenCalled();
    },
  );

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

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PHOTO = {
  id: 7,
  kind: "STUDENT_IMAGE",
  storageKey: "0b9f1c9e-3f43-4b8e-9a51-2d0c8f1e6a11.png",
  mimeType: "image/png",
  originalName: "ayaan.png",
} as const;
const DOCUMENT = {
  id: 8,
  kind: "DOCUMENT",
  storageKey: "5a0c7d1e-8b2f-4e6a-9c3d-1f2e3a4b5c6d.pdf",
  mimeType: "application/pdf",
  originalName: "Birth certificate.pdf",
} as const;

function get(id: string) {
  return GET(new Request(`http://localhost/api/admission-files/${id}`), {
    params: Promise.resolve({ id }),
  });
}

describe("GET /api/admission-files/[id]", () => {
  beforeEach(() => {
    vi.mocked(uploads.readStoredFile).mockResolvedValue(PNG_BYTES);
  });

  it("answers 401 to a signed-out visitor, before looking the file up", async () => {
    signIn(null);
    const response = await get("7");
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(queries.findAdmissionFile).not.toHaveBeenCalled();
  });

  it.each(["teacher", "student"] as const)(
    "answers 403 to a %s, before looking the file up",
    async (role) => {
      signIn(role);
      vi.mocked(queries.findAdmissionFile).mockResolvedValue(PHOTO);
      const response = await get("7");
      expect(response.status).toBe(403);
      expect(queries.findAdmissionFile).not.toHaveBeenCalled();
      expect(uploads.readStoredFile).not.toHaveBeenCalled();
    },
  );

  it("answers 404 to an admin for an unknown or malformed id", async () => {
    signIn("admin");
    vi.mocked(queries.findAdmissionFile).mockResolvedValue(null);
    expect((await get("999")).status).toBe(404);
    expect((await get("abc")).status).toBe(404);
    expect(queries.findAdmissionFile).toHaveBeenCalledTimes(1);
  });

  it("answers 404 when the file is missing on disk", async () => {
    signIn("admin");
    vi.mocked(queries.findAdmissionFile).mockResolvedValue(PHOTO);
    vi.mocked(uploads.readStoredFile).mockResolvedValue(null);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await get("7")).status).toBe(404);
    expect(error).toHaveBeenCalledWith(expect.any(String), { id: 7 });
    error.mockRestore();
  });

  it("shows a photo inline to an admin", async () => {
    signIn("admin");
    vi.mocked(queries.findAdmissionFile).mockResolvedValue(PHOTO);
    const response = await get("7");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Disposition")).toBe("inline");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toMatch(/^private/);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("sends the document as a download with its original name", async () => {
    signIn("admin");
    vi.mocked(queries.findAdmissionFile).mockResolvedValue(DOCUMENT);
    const response = await get("8");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="Birth certificate\.pdf"/,
    );
  });
});
