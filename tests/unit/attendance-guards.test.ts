// Attendance's guards on the setup pages before it (BR-G3): a class or
// section with daily or subject attendance can't be deleted, asked after
// the checks that were there before it (students, Class Setup, the class
// and exam routines, exam assigns, homework), against a mocked database.
// Subjects and Subject Assign have their attendance guards tested with the
// rest of their actions; subjectAttendanceLeftBehind is the rule Subject
// Assign uses.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const db = {
  schoolClass: { deleteMany: vi.fn() },
  section: { deleteMany: vi.fn() },
  classSetup: { findMany: vi.fn() },
  classSetupSection: { findMany: vi.fn() },
  studentEnrollment: { findMany: vi.fn() },
  classRoutine: { findMany: vi.fn() },
  examRoutine: { findMany: vi.fn() },
  examAssign: { groupBy: vi.fn() },
  homework: { groupBy: vi.fn() },
  attendance: { groupBy: vi.fn() },
  subjectAttendance: { groupBy: vi.fn() },
  // Asked last, after attendance (admission-guards.test.ts).
  onlineAdmission: { findMany: vi.fn() },
  feesAssign: { findMany: vi.fn() },
};
vi.mock("@/lib/db", () => ({ prisma: db }));

const academic = await import("@/features/academic/actions");
const { subjectAttendanceLeftBehind } =
  await import("@/features/attendance/rules");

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
  db.schoolClass.deleteMany.mockResolvedValue({ count: 1 });
  db.section.deleteMany.mockResolvedValue({ count: 1 });
});

describe("deleting a class or section attendance uses", () => {
  it.each([
    ["class", "classId", academic.deleteClass, db.schoolClass],
    ["section", "sectionId", academic.deleteSection, db.section],
  ] as const)(
    "a %s with daily attendance is refused, and nothing is deleted",
    async (noun, column, remove, table) => {
      db.attendance.groupBy.mockResolvedValue([{ [column]: 4 }]);
      expect(await remove(4)).toEqual({
        ok: false,
        error: `This ${noun} is used in attendance and can't be deleted.`,
        code: "IN_USE",
      });
      expect(db.attendance.groupBy).toHaveBeenCalledWith({
        by: [column],
        where: { [column]: { in: [4] } },
      });
      expect(db.homework.groupBy).toHaveBeenCalled();
      expect(table.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("a class with subject attendance only is refused too", async () => {
    db.subjectAttendance.groupBy.mockResolvedValue([{ classId: 4 }]);
    expect(await academic.deleteClass(4)).toMatchObject({
      ok: false,
      error: "This class is used in attendance and can't be deleted.",
    });
    expect(db.subjectAttendance.groupBy).toHaveBeenCalledWith({
      by: ["classId"],
      where: { classId: { in: [4] } },
    });
    expect(db.schoolClass.deleteMany).not.toHaveBeenCalled();
  });

  it("several ticked classes: refused as a whole, with the plural message", async () => {
    db.attendance.groupBy.mockResolvedValue([{ classId: 5 }]);
    expect(await academic.deleteClasses([4, 5])).toEqual({
      ok: false,
      error:
        "Some selected classes are used in attendance. Nothing was deleted.",
      code: "IN_USE",
    });
    expect(db.schoolClass.deleteMany).not.toHaveBeenCalled();
  });

  it("names homework first when both use the section", async () => {
    db.homework.groupBy.mockResolvedValue([{ sectionId: 4 }]);
    db.attendance.groupBy.mockResolvedValue([{ sectionId: 4 }]);
    expect(await academic.deleteSection(4)).toMatchObject({
      error: "This section is used in homework and can't be deleted.",
    });
    expect(db.attendance.groupBy).not.toHaveBeenCalled();
  });

  it("says why when the foreign key refuses it (attendance taken meanwhile)", async () => {
    const { Prisma } = await import("@/generated/prisma/client");
    db.attendance.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ sectionId: 4 }]);
    db.section.deleteMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("foreign key", {
        code: "P2003",
        clientVersion: "test",
      }),
    );
    expect(await academic.deleteSection(4)).toEqual({
      ok: false,
      error: "This section is used in attendance and can't be deleted.",
      code: "IN_USE",
    });
  });
});

describe("subjectAttendanceLeftBehind", () => {
  const TAKEN = [
    { subjectId: 13, subjectName: "Physics" },
    { subjectId: 12, subjectName: "English" },
  ];

  it("names the first subject by name that leaves the assign", () => {
    expect(subjectAttendanceLeftBehind(TAKEN, [11], "One (A)")).toBe(
      "English has subject attendance in One (A) and can't be removed.",
    );
    expect(subjectAttendanceLeftBehind(TAKEN, [12], "One (A)")).toBe(
      "Physics has subject attendance in One (A) and can't be removed.",
    );
  });

  it("is null when every subject with attendance stays, or none has any", () => {
    expect(subjectAttendanceLeftBehind(TAKEN, [12, 13, 14], "One (A)")).toBe(
      null,
    );
    expect(subjectAttendanceLeftBehind([], [], "One (A)")).toBe(null);
  });
});
