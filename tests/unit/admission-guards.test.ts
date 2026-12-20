// The online applications' guards on the setup pages (BR-G3): a class,
// section or shift that an application uses can't be deleted, asked after
// every check that was there before it (students, Class Setup, the class
// and exam routines, exam assigns, homework, attendance), against a mocked
// database. Deleting the application (A-35) frees it.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const db = {
  schoolClass: { deleteMany: vi.fn() },
  section: { deleteMany: vi.fn() },
  shift: { deleteMany: vi.fn() },
  classSetup: { findMany: vi.fn() },
  classSetupSection: { findMany: vi.fn() },
  studentEnrollment: { findMany: vi.fn() },
  classRoutine: { findMany: vi.fn() },
  examRoutine: { findMany: vi.fn() },
  examAssign: { groupBy: vi.fn() },
  homework: { groupBy: vi.fn() },
  attendance: { groupBy: vi.fn() },
  subjectAttendance: { groupBy: vi.fn() },
  onlineAdmission: { findMany: vi.fn() },
  feesAssign: { findMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({ prisma: db }));

const academic = await import("@/features/academic/actions");

beforeEach(() => {
  vi.resetAllMocks();
  // Nothing uses anything, until a test says so.
  for (const table of [
    db.classSetup,
    db.classSetupSection,
    db.studentEnrollment,
    db.classRoutine,
    db.examRoutine,
    db.onlineAdmission,
    db.feesAssign,
  ]) {
    table.findMany.mockResolvedValue([]);
  }
  for (const table of [
    db.examAssign,
    db.homework,
    db.attendance,
    db.subjectAttendance,
  ]) {
    table.groupBy.mockResolvedValue([]);
  }
  for (const table of [db.schoolClass, db.section, db.shift]) {
    table.deleteMany.mockResolvedValue({ count: 1 });
  }
});

describe("deleting a class, section or shift an online application uses", () => {
  it.each([
    ["class", "classId", academic.deleteClass, db.schoolClass],
    ["section", "sectionId", academic.deleteSection, db.section],
    ["shift", "shiftId", academic.deleteShift, db.shift],
  ] as const)(
    "a %s with an application is refused, and nothing is deleted",
    async (noun, column, remove, table) => {
      db.onlineAdmission.findMany.mockResolvedValue([{ [column]: 4 }]);
      expect(await remove(4)).toEqual({
        ok: false,
        error: `This ${noun} has online applications and can't be deleted.`,
        code: "IN_USE",
      });
      expect(db.onlineAdmission.findMany).toHaveBeenCalledWith({
        where: { [column]: { in: [4] } },
        select: { [column]: true },
        distinct: [column],
      });
      expect(table.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("several ticked sections: refused as a whole, with the plural message", async () => {
    db.onlineAdmission.findMany.mockResolvedValue([{ sectionId: 5 }]);
    expect(await academic.deleteSections([4, 5])).toEqual({
      ok: false,
      error:
        "Some selected sections have online applications. Nothing was deleted.",
      code: "IN_USE",
    });
    expect(db.section.deleteMany).not.toHaveBeenCalled();
  });

  it("names attendance first when both use the class", async () => {
    db.attendance.groupBy.mockResolvedValue([{ classId: 4 }]);
    db.onlineAdmission.findMany.mockResolvedValue([{ classId: 4 }]);
    expect(await academic.deleteClass(4)).toMatchObject({
      error: "This class is used in attendance and can't be deleted.",
    });
    expect(db.onlineAdmission.findMany).not.toHaveBeenCalled();
  });

  it("says why when the foreign key refuses it (an application sent meanwhile)", async () => {
    const { Prisma } = await import("@/generated/prisma/client");
    db.onlineAdmission.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ classId: 4 }]);
    db.schoolClass.deleteMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("foreign key", {
        code: "P2003",
        clientVersion: "test",
      }),
    );
    expect(await academic.deleteClass(4)).toEqual({
      ok: false,
      error: "This class has online applications and can't be deleted.",
      code: "IN_USE",
    });
  });

  it("deletes a shift no application uses", async () => {
    expect(await academic.deleteShift(4)).toEqual({ ok: true });
    expect(db.shift.deleteMany).toHaveBeenCalled();
  });
});
