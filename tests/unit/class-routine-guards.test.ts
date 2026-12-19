// The class routine's guards on the setup pages before it (BR-G3, BR-A1):
// a class, section or shift with periods can't be deleted, and a Class
// Setup can't drop a class-section pair the routine uses, nor be deleted
// while its class has periods. Each one is asked after the checks that were
// there before it (students, Class Setup, Subject Assign), against a mocked
// database. Time slots, rooms, subjects, Subject Assign and staff have their
// routine guards tested with the rest of their actions.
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
  shift: { deleteMany: vi.fn() },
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
  // Asked after the class routine (exam-routine-guards.test.ts).
  examRoutine: { findFirst: vi.fn(), findMany: vi.fn() },
  // Asked after the exam routine (exam-assign-guards.test.ts).
  examAssign: { findFirst: vi.fn(), groupBy: vi.fn() },
  homework: { findFirst: vi.fn(), groupBy: vi.fn() },
  // Asked last, after attendance (admission-guards.test.ts).
  onlineAdmission: { findMany: vi.fn() },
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
    db.onlineAdmission,
  ]) {
    table.findMany.mockResolvedValue([]);
  }
  db.examRoutine.findFirst.mockResolvedValue(null);
  db.examAssign.findFirst.mockResolvedValue(null);
  db.homework.findFirst.mockResolvedValue(null);
  db.examAssign.groupBy.mockResolvedValue([]);
  db.homework.groupBy.mockResolvedValue([]);
  for (const table of [db.schoolClass, db.section, db.shift, db.classSetup]) {
    table.deleteMany.mockResolvedValue({ count: 1 });
  }
});

describe("deleting a class, section or shift the class routine uses", () => {
  it.each([
    ["class", "classes", "classId", academic.deleteClass, db.schoolClass],
    ["section", "sections", "sectionId", academic.deleteSection, db.section],
    ["shift", "shifts", "shiftId", academic.deleteShift, db.shift],
  ] as const)(
    "a %s with periods is refused, and nothing is deleted",
    async (noun, _plural, column, remove, table) => {
      db.classRoutine.findMany.mockResolvedValue([{ [column]: 4 }]);
      expect(await remove(4)).toEqual({
        ok: false,
        error: `This ${noun} is used in the class routine and can't be deleted.`,
        code: "IN_USE",
      });
      expect(db.classRoutine.findMany).toHaveBeenCalledWith({
        where: { [column]: { in: [4] } },
        select: { [column]: true },
        distinct: [column],
      });
      expect(table.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("several ticked classes: refused as a whole, with the plural message", async () => {
    db.classRoutine.findMany.mockResolvedValue([{ classId: 5 }]);
    expect(await academic.deleteClasses([4, 5])).toEqual({
      ok: false,
      error:
        "Some selected classes are used in the class routine. Nothing was deleted.",
      code: "IN_USE",
    });
    expect(db.schoolClass.deleteMany).not.toHaveBeenCalled();
  });

  it("names students first: the routine is the last check", async () => {
    db.studentEnrollment.findMany.mockResolvedValue([{ shiftId: 4 }]);
    db.classRoutine.findMany.mockResolvedValue([{ shiftId: 4 }]);
    expect(await academic.deleteShift(4)).toMatchObject({
      error: "This shift has students and can't be deleted.",
    });
    expect(db.classRoutine.findMany).not.toHaveBeenCalled();
  });

  it("deletes a shift nothing uses", async () => {
    expect(await academic.deleteShift(4)).toEqual({ ok: true });
    expect(db.shift.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [4] } },
    });
  });
});

/**
 * Class Setup 9: class 3 (Three) with sections 1 (A) and 2 (B), both active.
 * `used` says which of the section checks find section B: students,
 * Subject Assign or the class routine.
 */
function savedSetup(used: "students" | "subjectAssigns" | "classRoutines") {
  db.classSetup.findUnique.mockImplementation(async ({ where }: Args) => {
    if (where["id"] === 9) {
      return { classId: 3, sections: [{ sectionId: 1 }, { sectionId: 2 }] };
    }
    return where["classId"] === 3 ? { id: 9 } : null;
  });
  db.schoolClass.findUnique.mockResolvedValue({ status: "ACTIVE" });
  db.section.findMany.mockImplementation(async ({ where }: Args) => {
    const check =
      "enrollments" in where
        ? "students"
        : "subjectAssigns" in where
          ? "subjectAssigns"
          : "classRoutines" in where
            ? "classRoutines"
            : null;
    if (check === null) {
      return [
        { id: 1, status: "ACTIVE" },
        { id: 2, status: "ACTIVE" },
      ];
    }
    return check === used ? [{ name: "B" }] : [];
  });
}

const KEEP_A = { classId: "3", sectionIds: [1], status: "ACTIVE" };

describe("Class Setup and the class routine (BR-A1)", () => {
  it("refuses to untick a section the class routine uses for the class", async () => {
    savedSetup("classRoutines");
    expect(await classSetup.updateClassSetup(9, KEEP_A)).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        sectionIds:
          "Section B is used in the class routine for this class and can't be removed.",
      },
    });
    expect(db.section.findMany).toHaveBeenCalledWith({
      where: { id: { in: [2] }, classRoutines: { some: { classId: 3 } } },
      orderBy: { name: "asc" },
      select: { name: true },
    });
    expect(db.classSetupSection.deleteMany).not.toHaveBeenCalled();
  });

  it("names Subject Assign before the class routine", async () => {
    savedSetup("subjectAssigns");
    expect(await classSetup.updateClassSetup(9, KEEP_A)).toMatchObject({
      fieldErrors: {
        sectionIds:
          "Section B is used in Subject Assign for this class and can't be removed.",
      },
    });
  });

  it("unticks a section nothing uses", async () => {
    savedSetup("students");
    db.section.findMany.mockImplementation(async ({ where }: Args) =>
      "id" in where && Object.keys(where).length === 1
        ? [{ id: 1, status: "ACTIVE" }]
        : [],
    );
    expect(await classSetup.updateClassSetup(9, KEEP_A)).toEqual({
      ok: true,
      data: { id: 9 },
    });
    expect(db.classSetupSection.deleteMany).toHaveBeenCalledWith({
      where: { classSetupId: 9, sectionId: { notIn: [1] } },
    });
  });

  it("refuses to move a setup to another class while its class has periods", async () => {
    savedSetup("classRoutines");
    db.studentEnrollment.findFirst.mockResolvedValue(null);
    db.subjectAssign.findFirst.mockResolvedValue(null);
    db.classRoutine.findFirst.mockResolvedValue({ id: 1 });
    expect(
      await classSetup.updateClassSetup(9, { ...KEEP_A, classId: "4" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        classId:
          "This class is used in the class routine, so its setup can't move to another class.",
      },
    });
    expect(db.classRoutine.findFirst).toHaveBeenCalledWith({
      where: { classId: 3 },
      select: { id: true },
    });
    expect(db.classSetup.update).not.toHaveBeenCalled();
  });

  it("refuses to delete a setup whose class has periods", async () => {
    savedSetup("classRoutines");
    db.classSetup.findMany.mockImplementation(async ({ where }: Args) =>
      JSON.stringify(where["class"]).includes("classRoutines")
        ? [{ id: 9 }]
        : [],
    );
    expect(await classSetup.deleteClassSetup(9)).toEqual({
      ok: false,
      error:
        "This class setup is used in the class routine and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.classSetup.findMany).toHaveBeenCalledWith({
      where: { id: { in: [9] }, class: { classRoutines: { some: {} } } },
      select: { id: true },
    });
    expect(db.classSetup.deleteMany).not.toHaveBeenCalled();
  });
});
