// A-31 delete of a student who has marks (A-24): marks_register_entry points
// at the student with ON DELETE RESTRICT, so the delete fails on the
// foreign key (P2003), the transaction rolls back and the admin is told to
// set the student Inactive instead; no file is removed from disk.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => null),
}));
vi.mock("@/lib/uploads", () => ({
  checkDocument: vi.fn(),
  checkImage: vi.fn(),
  createFileRow: vi.fn(),
  removeStoredFiles: vi.fn(),
  storeFiles: vi.fn(),
}));

const tx = vi.hoisted(() => ({
  student: { findUnique: vi.fn(), delete: vi.fn() },
  studentDocument: { deleteMany: vi.fn() },
  studentEnrollment: { deleteMany: vi.fn() },
  file: { deleteMany: vi.fn() },
  user: { delete: vi.fn() },
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: vi.fn(async (work: (client: typeof tx) => unknown) =>
      work(tx),
    ),
  },
}));

const { deleteStudent } = await import("@/features/students/students/actions");
const { removeStoredFiles } = await import("@/lib/uploads");
const { STUDENT_MESSAGES } = await import("@/features/students/students/rules");

beforeEach(() => {
  vi.clearAllMocks();
  tx.student.findUnique.mockResolvedValue({
    userId: "u-student",
    imageFile: null,
    previousSchoolFile: null,
    documents: [],
  });
});

describe("deleteStudent of a student with marks", () => {
  it("is refused with the records message", async () => {
    const { Prisma } = await import("@/generated/prisma/client");
    tx.student.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        "Foreign key constraint failed",
        {
          code: "P2003",
          clientVersion: "7.10.1",
          meta: { constraint: "marks_register_entry_student_id_fkey" },
        },
      ),
    );
    expect(await deleteStudent(7)).toEqual({
      ok: false,
      error: STUDENT_MESSAGES.hasRecords,
      code: "IN_USE",
    });
    expect(STUDENT_MESSAGES.hasRecords).toBe(
      "This student has records and can't be deleted. Set the student Inactive instead.",
    );
    expect(tx.user.delete).not.toHaveBeenCalled();
    expect(removeStoredFiles).not.toHaveBeenCalled();
  });
});
