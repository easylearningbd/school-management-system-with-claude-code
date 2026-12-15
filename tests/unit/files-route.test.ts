// GET /api/files/[id] and canViewFile (PRD §8.1): 401 signed out, 404 for an
// unknown id, 403 when the role may not see the file, and the stored type
// with nosniff and private caching when it may.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock("@/lib/uploads", () => ({
  findServedFile: vi.fn(),
  readStoredFile: vi.fn(),
}));

const { auth } = await import("@/lib/auth");
const uploads = await import("@/lib/uploads");
const { canViewFile } = await import("@/lib/permissions");
const { GET } = await import("@/app/api/files/[id]/route");

type Role = "admin" | "teacher" | "student";

function signIn(role: Role | null) {
  const session =
    role === null ? null : { session: {}, user: { id: `u-${role}`, role } };
  // The mock stands in for Better Auth's typed getSession; only `user.role`
  // is read by getCurrentUser.
  vi.mocked(auth.api.getSession).mockResolvedValue(
    session as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
}

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function storedFile(guardianImage: boolean) {
  return {
    id: 7,
    storageKey: "0b9f1c9e-3f43-4b8e-9a51-2d0c8f1e6a11.png",
    mimeType: "image/png",
    use: { guardianImage },
  };
}

function get(id: string) {
  return GET(new Request(`http://localhost/api/files/${id}`), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(uploads.readStoredFile).mockResolvedValue(PNG_BYTES);
});

describe("canViewFile", () => {
  const guardianPhoto = { use: { guardianImage: true } };
  const otherFile = { use: { guardianImage: false } };

  it("lets an admin see every file", () => {
    expect(canViewFile({ role: "admin" }, guardianPhoto)).toBe(true);
    expect(canViewFile({ role: "admin" }, otherFile)).toBe(true);
  });

  it("lets a teacher see guardian photos only", () => {
    expect(canViewFile({ role: "teacher" }, guardianPhoto)).toBe(true);
    expect(canViewFile({ role: "teacher" }, otherFile)).toBe(false);
  });

  it("lets a student see no file", () => {
    expect(canViewFile({ role: "student" }, guardianPhoto)).toBe(false);
    expect(canViewFile({ role: "student" }, otherFile)).toBe(false);
  });
});

describe("GET /api/files/[id]", () => {
  it("answers 401 when signed out, before looking the file up", async () => {
    signIn(null);
    const response = await get("7");
    expect(response.status).toBe(401);
    expect(uploads.findServedFile).not.toHaveBeenCalled();
  });

  it.each(["abc", "0", "-1", "1.5", "99999999999"])(
    "answers 404 for the id %j without a query",
    async (id) => {
      signIn("admin");
      expect((await get(id)).status).toBe(404);
      expect(uploads.findServedFile).not.toHaveBeenCalled();
    },
  );

  it("answers 404 for an unknown id", async () => {
    signIn("admin");
    vi.mocked(uploads.findServedFile).mockResolvedValue(null);
    expect((await get("999999")).status).toBe(404);
    expect(uploads.findServedFile).toHaveBeenCalledWith(999999);
  });

  it("answers 403 to a student, and to a teacher for a non-guardian file", async () => {
    signIn("student");
    vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(true));
    expect((await get("7")).status).toBe(403);

    signIn("teacher");
    vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(false));
    expect((await get("7")).status).toBe(403);
    expect(uploads.readStoredFile).not.toHaveBeenCalled();
  });

  it.each(["admin", "teacher"] as const)(
    "serves a guardian photo to a %s with safe headers",
    async (role) => {
      signIn(role);
      vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(true));
      const response = await get("7");
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Cache-Control")).toBe("private");
      expect(response.headers.get("Content-Length")).toBe("8");
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
    },
  );

  it("answers 404 and logs only the id when the file is missing on disk", async () => {
    signIn("admin");
    vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(true));
    vi.mocked(uploads.readStoredFile).mockResolvedValue(null);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await get("7")).status).toBe(404);
    expect(log).toHaveBeenCalledWith(
      "[files] a file row has no file on disk:",
      { id: 7 },
    );
    log.mockRestore();
  });
});
