// GET /api/files/[id] and canViewFile (PRD §8.1): 401 signed out, 404 for an
// unknown id, 403 when the role may not see the file, and the stored type
// with nosniff and private caching when it may. Documents are downloads.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ toString: (): string => "" })),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));
// requireRole reads the student's must-change-password flag; the route only
// uses getCurrentUser, so the database is never asked.
vi.mock("@/lib/db", () => ({ prisma: {} }));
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

type Use = {
  guardianImage: boolean;
  studentImageOf: string | null;
  staffImage: boolean;
  document: boolean;
};
const NO_USE: Use = {
  guardianImage: false,
  studentImageOf: null,
  staffImage: false,
  document: false,
};
const GUARDIAN_PHOTO: Use = { ...NO_USE, guardianImage: true };
// Photos of the signed-in test student ("u-student") and of another student.
const OWN_PHOTO: Use = { ...NO_USE, studentImageOf: "u-student" };
const OTHER_PHOTO: Use = { ...NO_USE, studentImageOf: "u-other" };
const DOCUMENT: Use = { ...NO_USE, document: true };
const STAFF_PHOTO: Use = { ...NO_USE, staffImage: true };

function storedFile(use: Use, originalName = "photo.png") {
  return {
    id: 7,
    storageKey: "0b9f1c9e-3f43-4b8e-9a51-2d0c8f1e6a11.png",
    mimeType: "image/png",
    originalName,
    use,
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
  const admin = { id: "u-admin", role: "admin" } as const;
  const teacher = { id: "u-teacher", role: "teacher" } as const;
  const student = { id: "u-student", role: "student" } as const;
  const can = (
    user: typeof admin | typeof teacher | typeof student,
    use: Use,
  ) => canViewFile(user, { use });

  it("lets an admin see every file, documents too", () => {
    for (const use of [
      GUARDIAN_PHOTO,
      OWN_PHOTO,
      OTHER_PHOTO,
      DOCUMENT,
      STAFF_PHOTO,
      NO_USE,
    ]) {
      expect(can(admin, use)).toBe(true);
    }
  });

  it("shows staff photos and documents to admins only (A-48)", () => {
    for (const user of [teacher, student]) {
      expect(can(user, STAFF_PHOTO)).toBe(false);
      expect(can(user, DOCUMENT)).toBe(false);
    }
    // A teacher's own staff photo too: the Staff list is admin only.
    expect(can(teacher, { ...STAFF_PHOTO, studentImageOf: null })).toBe(false);
  });

  it("lets a teacher see guardian and student photos, not documents", () => {
    expect(can(teacher, GUARDIAN_PHOTO)).toBe(true);
    expect(can(teacher, OTHER_PHOTO)).toBe(true);
    expect(can(teacher, DOCUMENT)).toBe(false);
    expect(can(teacher, NO_USE)).toBe(false);
  });

  it("lets a student see their own photo only", () => {
    expect(can(student, OWN_PHOTO)).toBe(true);
    expect(can(student, OTHER_PHOTO)).toBe(false);
    expect(can(student, GUARDIAN_PHOTO)).toBe(false);
    expect(can(student, DOCUMENT)).toBe(false);
    expect(can(student, NO_USE)).toBe(false);
  });

  it("never shows a document to anyone but an admin, whatever else uses it", () => {
    const both: Use = { ...OWN_PHOTO, guardianImage: true, document: true };
    expect(can(teacher, both)).toBe(false);
    expect(can(student, both)).toBe(false);
    const staffToo: Use = {
      ...OWN_PHOTO,
      guardianImage: true,
      staffImage: true,
    };
    expect(can(teacher, staffToo)).toBe(false);
    expect(can(student, staffToo)).toBe(false);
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

  it("answers 403 to a student for another's photo, and to a teacher for a document", async () => {
    signIn("student");
    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(OTHER_PHOTO),
    );
    expect((await get("7")).status).toBe(403);
    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(GUARDIAN_PHOTO),
    );
    expect((await get("7")).status).toBe(403);

    signIn("teacher");
    vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(DOCUMENT));
    expect((await get("7")).status).toBe(403);
    expect(uploads.readStoredFile).not.toHaveBeenCalled();
  });

  it("serves a student their own photo", async () => {
    signIn("student");
    vi.mocked(uploads.findServedFile).mockResolvedValue(storedFile(OWN_PHOTO));
    const response = await get("7");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe("inline");
  });

  it("sends a document as a download with a safe file name", async () => {
    signIn("admin");
    vi.mocked(uploads.findServedFile).mockResolvedValue({
      ...storedFile(DOCUMENT, 'Birth "cert"\r\nX: y (2026)\'s.pdf'),
      mimeType: "application/pdf",
    });
    const response = await get("7");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="Birth _cert___X_ y (2026)_s.pdf"; ' +
        "filename*=UTF-8''Birth%20%22cert%22%0D%0AX%3A%20y%20%282026%29%27s.pdf",
    );
  });

  it.each(["admin", "teacher"] as const)(
    "serves a guardian photo to a %s with safe headers",
    async (role) => {
      signIn(role);
      vi.mocked(uploads.findServedFile).mockResolvedValue(
        storedFile(GUARDIAN_PHOTO),
      );
      const response = await get("7");
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(response.headers.get("Content-Disposition")).toBe("inline");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Cache-Control")).toBe("private");
      expect(response.headers.get("Content-Length")).toBe("8");
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
    },
  );

  it("answers 404 and logs only the id when the file is missing on disk", async () => {
    signIn("admin");
    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(GUARDIAN_PHOTO),
    );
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
