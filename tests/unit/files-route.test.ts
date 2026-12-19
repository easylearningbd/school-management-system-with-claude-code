// GET /api/files/[id] and canViewFile (PRD §8.1): 401 signed out, 404 for an
// unknown id, 403 when the role may not see the file, and the stored type
// with nosniff and private caching when it may. Documents are downloads,
// homework files too.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassSectionInSession, FileUse } from "@/lib/uploads";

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
vi.mock("@/lib/uploads", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/uploads")>();
  return {
    servedAsDownload: actual.servedAsDownload,
    findServedFile: vi.fn(),
    readStoredFile: vi.fn(),
  };
});
// The class-section a student gets homework in, looked up by the route.
vi.mock("@/features/students/enrollment", () => ({
  getHomeworkClassSection: vi.fn(),
}));

const { auth } = await import("@/lib/auth");
const uploads = await import("@/lib/uploads");
const enrollment = await import("@/features/students/enrollment");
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

type Use = FileUse;
const NO_USE: Use = {
  guardianImage: false,
  studentImageOf: null,
  staffImage: false,
  document: false,
  homeworkDocument: null,
  submissionFileOf: null,
  leaveAttachmentOf: null,
};
const GUARDIAN_PHOTO: Use = { ...NO_USE, guardianImage: true };
// Photos of the signed-in test student ("u-student") and of another student.
const OWN_PHOTO: Use = { ...NO_USE, studentImageOf: "u-student" };
const OTHER_PHOTO: Use = { ...NO_USE, studentImageOf: "u-other" };
const DOCUMENT: Use = { ...NO_USE, document: true };
const STAFF_PHOTO: Use = { ...NO_USE, staffImage: true };
// The document of an Active homework for class 3, section 4 in session 2,
// and the class-sections a student may be in.
const ZZ_A: ClassSectionInSession = { sessionId: 2, classId: 3, sectionId: 4 };
const HOMEWORK_DOC: Use = {
  ...NO_USE,
  homeworkDocument: { ...ZZ_A, active: true },
};
const INACTIVE_HOMEWORK_DOC: Use = {
  ...NO_USE,
  homeworkDocument: { ...ZZ_A, active: false },
};
// The signed-in test student's submission (or answer) file, and another's.
const OWN_SUBMISSION: Use = { ...NO_USE, submissionFileOf: "u-student" };
const OTHER_SUBMISSION: Use = { ...NO_USE, submissionFileOf: "u-other" };
// The attachment of the signed-in test student's leave request, and another's.
const OWN_LEAVE: Use = { ...NO_USE, leaveAttachmentOf: "u-student" };
const OTHER_LEAVE: Use = { ...NO_USE, leaveAttachmentOf: "u-other" };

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
    classSection: ClassSectionInSession | null = null,
  ) => canViewFile(user, { use }, classSection);

  it("lets an admin see every file, documents too", () => {
    for (const use of [
      GUARDIAN_PHOTO,
      OWN_PHOTO,
      OTHER_PHOTO,
      DOCUMENT,
      STAFF_PHOTO,
      NO_USE,
      HOMEWORK_DOC,
      INACTIVE_HOMEWORK_DOC,
      OWN_SUBMISSION,
      OTHER_SUBMISSION,
      OWN_LEAVE,
      OTHER_LEAVE,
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

  it("lets a teacher see every homework document and every submission file (OQ-2)", () => {
    expect(can(teacher, HOMEWORK_DOC)).toBe(true);
    expect(can(teacher, INACTIVE_HOMEWORK_DOC)).toBe(true);
    expect(can(teacher, OWN_SUBMISSION)).toBe(true);
    expect(can(teacher, OTHER_SUBMISSION)).toBe(true);
  });

  it("lets a student see an Active homework's document only in its own class-section and session", () => {
    expect(can(student, HOMEWORK_DOC, ZZ_A)).toBe(true);
    expect(can(student, HOMEWORK_DOC, { ...ZZ_A, sectionId: 5 })).toBe(false);
    expect(can(student, HOMEWORK_DOC, { ...ZZ_A, classId: 9 })).toBe(false);
    expect(can(student, HOMEWORK_DOC, { ...ZZ_A, sessionId: 1 })).toBe(false);
    // Not enrolled (or the lookup was not made): never.
    expect(can(student, HOMEWORK_DOC, null)).toBe(false);
    // An inactive homework is hidden from students (BR-H3), its file too.
    expect(can(student, INACTIVE_HOMEWORK_DOC, ZZ_A)).toBe(false);
  });

  it("lets a student see their own submission and answer files only", () => {
    expect(can(student, OWN_SUBMISSION)).toBe(true);
    expect(can(student, OTHER_SUBMISSION)).toBe(false);
    // Being in the same class-section changes nothing for another's file.
    expect(can(student, OTHER_SUBMISSION, ZZ_A)).toBe(false);
  });

  it("keeps existing files exactly as before: a homework enrollment opens nothing else", () => {
    for (const use of [GUARDIAN_PHOTO, OTHER_PHOTO, DOCUMENT, STAFF_PHOTO]) {
      expect(can(student, use, ZZ_A)).toBe(can(student, use, null));
    }
    expect(can(student, OWN_PHOTO, ZZ_A)).toBe(true);
    expect(can(teacher, DOCUMENT, ZZ_A)).toBe(false);
  });

  it("shows a leave attachment to admins and the requesting student only (A-42, S-08)", () => {
    expect(can(student, OWN_LEAVE)).toBe(true);
    expect(can(student, OTHER_LEAVE)).toBe(false);
    expect(can(student, OTHER_LEAVE, ZZ_A)).toBe(false);
    // Another student's attachment stays closed whatever else the file is.
    expect(can(student, { ...OWN_PHOTO, leaveAttachmentOf: "u-other" })).toBe(
      false,
    );
    // No teacher, not even for the student's photo on the same file.
    expect(can(teacher, OWN_LEAVE)).toBe(false);
    expect(can(teacher, OTHER_LEAVE)).toBe(false);
    expect(can(teacher, { ...OTHER_PHOTO, leaveAttachmentOf: "u-other" })).toBe(
      false,
    );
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
    // Even a homework or submission use doesn't open an admin-only file.
    const homeworkToo: Use = {
      ...HOMEWORK_DOC,
      ...OWN_SUBMISSION,
      document: true,
    };
    expect(can(teacher, homeworkToo)).toBe(false);
    expect(can(student, homeworkToo, ZZ_A)).toBe(false);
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

  it("looks up a student's class-section in the homework's session, and serves the document as a download", async () => {
    signIn("student");
    vi.mocked(uploads.findServedFile).mockResolvedValue({
      ...storedFile(HOMEWORK_DOC, "worksheet.pdf"),
      mimeType: "application/pdf",
    });
    vi.mocked(enrollment.getHomeworkClassSection).mockResolvedValue({
      classId: 3,
      sectionId: 4,
    });
    const response = await get("7");
    expect(enrollment.getHomeworkClassSection).toHaveBeenCalledWith(
      "u-student",
      2,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;/);

    // Another section, or no enrollment: 403, and the file is not read.
    vi.mocked(uploads.readStoredFile).mockClear();
    vi.mocked(enrollment.getHomeworkClassSection).mockResolvedValue({
      classId: 3,
      sectionId: 5,
    });
    expect((await get("7")).status).toBe(403);
    vi.mocked(enrollment.getHomeworkClassSection).mockResolvedValue(null);
    expect((await get("7")).status).toBe(403);
    expect(uploads.readStoredFile).not.toHaveBeenCalled();
  });

  it("serves a submission file to its student and teachers, as a download; 403 to another student", async () => {
    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(OWN_SUBMISSION, "answer.png"),
    );
    signIn("student");
    const own = await get("7");
    expect(own.status).toBe(200);
    expect(own.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    signIn("teacher");
    expect((await get("7")).status).toBe(200);

    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(OTHER_SUBMISSION, "answer.png"),
    );
    signIn("student");
    expect((await get("7")).status).toBe(403);
    // Only a homework document needs the enrollment.
    expect(enrollment.getHomeworkClassSection).not.toHaveBeenCalled();
  });

  it("serves a leave attachment to its student and admins, as a download; 403 to a teacher and another student", async () => {
    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(OWN_LEAVE, "note.png"),
    );
    signIn("student");
    const own = await get("7");
    expect(own.status).toBe(200);
    expect(own.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    signIn("admin");
    expect((await get("7")).status).toBe(200);
    signIn("teacher");
    expect((await get("7")).status).toBe(403);

    vi.mocked(uploads.findServedFile).mockResolvedValue(
      storedFile(OTHER_LEAVE, "note.png"),
    );
    signIn("student");
    expect((await get("7")).status).toBe(403);
    expect(enrollment.getHomeworkClassSection).not.toHaveBeenCalled();
  });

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
