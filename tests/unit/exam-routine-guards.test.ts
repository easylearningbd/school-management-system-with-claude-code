// The exam routine's guards on the setup pages before it (BR-G3, BR-A1): a
// class or section with exam routines can't be deleted, and a Class Setup
// can't drop a class-section pair an exam routine uses, move to another
// class, nor be deleted while its class has exam routines. Each one is asked
// after the checks that were there before it (students, Class Setup, Subject
// Assign, the class routine), against a mocked database. Time slots, rooms,
// subjects, exam types and Subject Assign have their exam routine guards
// tested with the rest of their actions.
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
  // Asked after the exam routine (exam-assign-guards.test.ts).
  examAssign: { findFirst: vi.fn(), groupBy: vi.fn() },
  homework: { findFirst: vi.fn(), groupBy: vi.fn() },
  $transaction: vi.fn(),
};
vi.mock("@/lib/db", () => ({ prisma: db }));

const academic = await import("@/features/academic/actions");
const classSetup = await import("@/features/academic/class-setup/actions");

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
  ]) {
    table.findMany.mockResolvedValue([]);
  }
  for (const table of [
    db.studentEnrollment,
    db.subjectAssign,
    db.classRoutine,
    db.examRoutine,
  ]) {
    table.findFirst.mockResolvedValue(null);
  }
  db.examAssign.findFirst.mockResolvedValue(null);
  db.homework.findFirst.mockResolvedValue(null);
  db.examAssign.groupBy.mockResolvedValue([]);
  db.homework.groupBy.mockResolvedValue([]);
  for (const table of [db.schoolClass, db.section, db.classSetup]) {
    table.deleteMany.mockResolvedValue({ count: 1 });
  }
});

describe("deleting a class or section an exam routine uses", () => {
  it.each([
    ["class", "classId", academic.deleteClass, db.schoolClass],
    ["section", "sectionId", academic.deleteSection, db.section],
  ] as const)(
    "a %s with exam routines is refused, and nothing is deleted",
    async (noun, column, remove, table) => {
      db.examRoutine.findMany.mockResolvedValue([{ [column]: 4 }]);
      expect(await remove(4)).toEqual({
        ok: false,
        error: `This ${noun} is used in the exam routine and can't be deleted.`,
        code: "IN_USE",
      });
      expect(db.examRoutine.findMany).toHaveBeenCalledWith({
        where: { [column]: { in: [4] } },
        select: { [column]: true },
        distinct: [column],
      });
      expect(db.classRoutine.findMany).toHaveBeenCalled();
      expect(table.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("several ticked sections: refused as a whole, with the plural message", async () => {
    db.examRoutine.findMany.mockResolvedValue([{ sectionId: 5 }]);
    expect(await academic.deleteSections([4, 5])).toEqual({
      ok: false,
      error:
        "Some selected sections are used in the exam routine. Nothing was deleted.",
      code: "IN_USE",
    });
    expect(db.section.deleteMany).not.toHaveBeenCalled();
  });

  it("names the class routine first when both use the class", async () => {
    db.classRoutine.findMany.mockResolvedValue([{ classId: 4 }]);
    db.examRoutine.findMany.mockResolvedValue([{ classId: 4 }]);
    expect(await academic.deleteClass(4)).toMatchObject({
      error: "This class is used in the class routine and can't be deleted.",
    });
    expect(db.examRoutine.findMany).not.toHaveBeenCalled();
  });
});

/**
 * Class Setup 9: class 3 (Three) with sections 1 (A) and 2 (B), both active.
 * Only the exam routine uses section B.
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
    if ("examRoutines" in where) return [{ name: "B" }];
    if (
      "enrollments" in where ||
      "subjectAssigns" in where ||
      "classRoutines" in where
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

describe("Class Setup and the exam routine (BR-A1)", () => {
  it("refuses to untick a section an exam routine uses for the class", async () => {
    savedSetup();
    expect(await classSetup.updateClassSetup(9, KEEP_A)).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        sectionIds:
          "Section B is used in the exam routine for this class and can't be removed.",
      },
    });
    expect(db.section.findMany).toHaveBeenCalledWith({
      where: { id: { in: [2] }, examRoutines: { some: { classId: 3 } } },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    expect(db.classSetupSection.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move a setup to another class while its class has exam routines", async () => {
    savedSetup();
    db.examRoutine.findFirst.mockResolvedValue({ id: 1 });
    expect(
      await classSetup.updateClassSetup(9, { ...KEEP_A, classId: "4" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        classId:
          "This class is used in the exam routine, so its setup can't move to another class.",
      },
    });
    expect(db.examRoutine.findFirst).toHaveBeenCalledWith({
      where: { classId: 3 },
      select: { id: true },
    });
    expect(db.classSetup.update).not.toHaveBeenCalled();
  });

  it("refuses to delete a setup whose class has exam routines", async () => {
    savedSetup();
    db.classSetup.findMany.mockImplementation(async ({ where }: Args) =>
      JSON.stringify(where["class"]).includes("examRoutines")
        ? [{ id: 9 }]
        : [],
    );
    expect(await classSetup.deleteClassSetup(9)).toEqual({
      ok: false,
      error:
        "This class setup is used in the exam routine and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.classSetup.findMany).toHaveBeenCalledWith({
      where: { id: { in: [9] }, class: { examRoutines: { some: {} } } },
      select: { id: true },
    });
    expect(db.classSetup.deleteMany).not.toHaveBeenCalled();
  });
});
