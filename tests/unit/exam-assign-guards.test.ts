// Exam Assign's guards on the setup pages before it (BR-G3, BR-A1): a class
// or section with exam assigns can't be deleted, and a Class Setup can't
// drop a class-section pair an exam assign uses, move to another class, nor
// be deleted while its class has exam assigns. Each one is asked after the
// checks that were there before it (students, Class Setup, Subject Assign,
// the class and exam routines), against a mocked database. Subjects, exam
// types and Subject Assign have their exam assign guards tested with the
// rest of their actions; assignsLeftBehind is the rule Subject Assign uses.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

type Where = Record<string, unknown>;
type Args = { where: Where };

const db = {
  schoolClass: { findUnique: vi.fn(), deleteMany: vi.fn() },
  section: { findMany: vi.fn(), deleteMany: vi.fn() },
  classSetup: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  classSetupSection: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
    createMany: vi.fn(),
  },
  studentEnrollment: { findFirst: vi.fn(), findMany: vi.fn() },
  subjectAssign: { findFirst: vi.fn() },
  classRoutine: { findFirst: vi.fn(), findMany: vi.fn() },
  examRoutine: { findFirst: vi.fn(), findMany: vi.fn() },
  examAssign: { findFirst: vi.fn(), groupBy: vi.fn() },
  homework: { findFirst: vi.fn(), groupBy: vi.fn() },
  attendance: { groupBy: vi.fn() },
  subjectAttendance: { groupBy: vi.fn() },
  // Asked last, after attendance (admission-guards.test.ts).
  onlineAdmission: { findMany: vi.fn() },
  feesAssign: { findMany: vi.fn() },
  $transaction: vi.fn(),
};
vi.mock("@/lib/db", () => ({ prisma: db }));

const academic = await import("@/features/academic/actions");
const classSetup = await import("@/features/academic/class-setup/actions");
const { assignsLeftBehind } =
  await import("@/features/examination/exam-assign/rules");

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation(
    (run: (tx: typeof db) => Promise<unknown>) => run(db),
  );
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
  db.examAssign.groupBy.mockResolvedValue([]);
  db.homework.groupBy.mockResolvedValue([]);
  db.attendance.groupBy.mockResolvedValue([]);
  db.subjectAttendance.groupBy.mockResolvedValue([]);
  for (const table of [
    db.studentEnrollment,
    db.subjectAssign,
    db.classRoutine,
    db.examRoutine,
    db.examAssign,
    db.homework,
  ]) {
    table.findFirst.mockResolvedValue(null);
  }
  for (const table of [db.schoolClass, db.section, db.classSetup]) {
    table.deleteMany.mockResolvedValue({ count: 1 });
  }
});

describe("deleting a class or section an exam assign uses", () => {
  it.each([
    ["class", "classId", academic.deleteClass, db.schoolClass],
    ["section", "sectionId", academic.deleteSection, db.section],
  ] as const)(
    "a %s with exam assigns is refused, and nothing is deleted",
    async (noun, column, remove, table) => {
      db.examAssign.groupBy.mockResolvedValue([{ [column]: 4 }]);
      expect(await remove(4)).toEqual({
        ok: false,
        error: `This ${noun} is used in exam assigns and can't be deleted.`,
        code: "IN_USE",
      });
      expect(db.examAssign.groupBy).toHaveBeenCalledWith({
        by: [column],
        where: { [column]: { in: [4] } },
      });
      expect(db.examRoutine.findMany).toHaveBeenCalled();
      expect(table.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("several ticked classes: refused as a whole, with the plural message", async () => {
    db.examAssign.groupBy.mockResolvedValue([{ classId: 5 }]);
    expect(await academic.deleteClasses([4, 5])).toEqual({
      ok: false,
      error:
        "Some selected classes are used in exam assigns. Nothing was deleted.",
      code: "IN_USE",
    });
    expect(db.schoolClass.deleteMany).not.toHaveBeenCalled();
  });

  it("names the exam routine first when both use the section", async () => {
    db.examRoutine.findMany.mockResolvedValue([{ sectionId: 4 }]);
    db.examAssign.groupBy.mockResolvedValue([{ sectionId: 4 }]);
    expect(await academic.deleteSection(4)).toMatchObject({
      error: "This section is used in the exam routine and can't be deleted.",
    });
    expect(db.examAssign.groupBy).not.toHaveBeenCalled();
  });

  it("says why when the foreign key refuses it (an assign added meanwhile)", async () => {
    const { Prisma } = await import("@/generated/prisma/client");
    db.examAssign.groupBy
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
      error: "This class is used in exam assigns and can't be deleted.",
      code: "IN_USE",
    });
  });
});

/**
 * Class Setup 9: class 3 (Three) with sections 1 (A) and 2 (B), both active.
 * Only exam assigns use section B.
 */
function savedSetup() {
  db.classSetup.findUnique.mockImplementation(async ({ where }: Args) => {
    if (where["id"] === 9) {
      return { classId: 3, sections: [{ sectionId: 1 }, { sectionId: 2 }] };
    }
    return where["classId"] === 3 ? { id: 9 } : null;
  });
  db.schoolClass.findUnique.mockResolvedValue({ status: "ACTIVE" });
  db.section.findMany.mockImplementation(async ({ where }: Args) => {
    if ("examAssigns" in where) return [{ name: "B" }];
    if (
      "enrollments" in where ||
      "subjectAssigns" in where ||
      "classRoutines" in where ||
      "examRoutines" in where
    ) {
      return [];
    }
    return [
      { id: 1, status: "ACTIVE" },
      { id: 2, status: "ACTIVE" },
    ];
  });
}

const KEEP_A = { classId: "3", sectionIds: [1], status: "ACTIVE" };

describe("Class Setup and exam assigns (BR-A1)", () => {
  it("refuses to untick a section an exam assign uses for the class", async () => {
    savedSetup();
    expect(await classSetup.updateClassSetup(9, KEEP_A)).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        sectionIds:
          "Section B is used in exam assigns for this class and can't be removed.",
      },
    });
    expect(db.section.findMany).toHaveBeenCalledWith({
      where: { id: { in: [2] }, examAssigns: { some: { classId: 3 } } },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    expect(db.classSetupSection.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move a setup to another class while its class has exam assigns", async () => {
    savedSetup();
    db.examAssign.findFirst.mockResolvedValue({ id: 1 });
    expect(
      await classSetup.updateClassSetup(9, { ...KEEP_A, classId: "4" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        classId:
          "This class is used in exam assigns, so its setup can't move to another class.",
      },
    });
    expect(db.examAssign.findFirst).toHaveBeenCalledWith({
      where: { classId: 3 },
      select: { id: true },
    });
    expect(db.classSetup.update).not.toHaveBeenCalled();
  });

  it("refuses to delete a setup whose class has exam assigns", async () => {
    savedSetup();
    db.classSetup.findMany.mockImplementation(async ({ where }: Args) =>
      JSON.stringify(where["class"]).includes("examAssigns") ? [{ id: 9 }] : [],
    );
    expect(await classSetup.deleteClassSetup(9)).toEqual({
      ok: false,
      error: "This class setup is used in exam assigns and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.classSetup.findMany).toHaveBeenCalledWith({
      where: { id: { in: [9] }, class: { examAssigns: { some: {} } } },
      select: { id: true },
    });
    expect(db.classSetup.deleteMany).not.toHaveBeenCalled();
  });
});

describe("assignsLeftBehind", () => {
  const subjects = [
    { subjectId: 2, subjectName: "Physics" },
    { subjectId: 1, subjectName: "English" },
  ];

  it("names the first subject by name that the edit or delete takes away", () => {
    expect(assignsLeftBehind(subjects, [], "One (A)")).toBe(
      "English has exam assigns in One (A). Delete them first.",
    );
    expect(assignsLeftBehind(subjects, [1], "One (A)")).toBe(
      "Physics has exam assigns in One (A). Delete them first.",
    );
  });

  it("is null when every subject with assigns stays, or there are none", () => {
    expect(assignsLeftBehind(subjects, [1, 2, 3], "One (A)")).toBeNull();
    expect(assignsLeftBehind([], [], "")).toBeNull();
  });
});
