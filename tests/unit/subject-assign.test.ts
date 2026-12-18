// A-09/A-10 Subject Assign: the form's schema, the rules (BR-A1, BR-A3,
// BR-G2), the row comparison of an update, and the actions against a mocked
// database: working session, one transaction, duplicate and race handling,
// and the class routine that follows the assign (BR-R1, OQ-18).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import {
  diffItems,
  rowField,
  SUBJECT_ASSIGN_MESSAGES as M,
  subjectAssignErrors,
  subjectLabel,
  type SubjectAssignFacts,
} from "@/features/academic/subject-assign/rules";
import {
  subjectAssignFieldErrors,
  subjectAssignSchema,
} from "@/features/academic/subject-assign/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/session", () => ({ getWorkingSession: vi.fn() }));

const db = {
  schoolClass: { findUnique: vi.fn() },
  section: { findUnique: vi.fn() },
  classSetupSection: { findFirst: vi.fn() },
  subjectAssign: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  subjectAssignItem: {
    deleteMany: vi.fn(),
    update: vi.fn(),
    createMany: vi.fn(),
  },
  subject: { findMany: vi.fn() },
  user: { findMany: vi.fn() },
  classRoutine: { findMany: vi.fn(), updateMany: vi.fn() },
  examRoutinePaper: { findMany: vi.fn() },
  examAssign: { findMany: vi.fn() },
  homework: { findMany: vi.fn() },
  subjectAttendance: { findMany: vi.fn() },
  $transaction: vi.fn(),
};
vi.mock("@/lib/db", () => ({ prisma: db }));

const actions = await import("@/features/academic/subject-assign/actions");
const { getWorkingSession } = await import("@/lib/session");
const { revalidatePath } = await import("next/cache");

const TEACHER = "teacherAbc123";
const GOOD = {
  classId: "3",
  sectionId: "7",
  status: "ACTIVE",
  rows: [
    { subjectId: "11", teacherId: TEACHER },
    { subjectId: "12", teacherId: TEACHER },
  ],
};
const PARSED = {
  classId: 3,
  sectionId: 7,
  status: "ACTIVE" as const,
  rows: [
    { subjectId: 11, teacherId: TEACHER },
    { subjectId: 12, teacherId: TEACHER },
  ],
};

function errorsOf(input: unknown) {
  const result = subjectAssignSchema.safeParse(input);
  return result.success ? {} : subjectAssignFieldErrors(result.error);
}

describe("subjectAssignSchema", () => {
  it("reads the ids; one teacher may teach several subjects", () => {
    expect(subjectAssignSchema.parse(GOOD)).toEqual(PARSED);
  });

  it("accepts its own output, as the server parses it again", () => {
    expect(subjectAssignSchema.parse(PARSED)).toEqual(PARSED);
  });

  it("asks for class, section and status", () => {
    expect(
      errorsOf({ ...GOOD, classId: "", sectionId: "", status: "" }),
    ).toEqual({
      classId: "Class is required",
      sectionId: "Section is required",
      status: "Status is required",
    });
  });

  it.each([[], undefined])("asks for at least one row (%j)", (rows) => {
    expect(errorsOf({ ...GOOD, rows })).toEqual({
      rows: "Add at least one subject and teacher",
    });
  });

  it("puts a row's messages under that row's fields", () => {
    expect(
      errorsOf({
        ...GOOD,
        rows: [
          { subjectId: "11", teacherId: TEACHER },
          { subjectId: "", teacherId: "" },
        ],
      }),
    ).toEqual({
      "rows.1.subjectId": "Subject is required",
      "rows.1.teacherId": "Teacher is required",
    });
  });

  it("refuses a subject chosen twice, on the repeat", () => {
    expect(
      errorsOf({
        ...GOOD,
        rows: [
          { subjectId: "11", teacherId: TEACHER },
          { subjectId: "12", teacherId: TEACHER },
          { subjectId: "11", teacherId: "other1" },
        ],
      }),
    ).toEqual({ "rows.2.subjectId": "This subject is already added" });
  });

  it.each(["", "   "])(
    "a missing teacher (%j) is only missing, with one message",
    (teacherId) => {
      const result = subjectAssignSchema.safeParse({
        ...GOOD,
        rows: [{ subjectId: "11", teacherId }],
      });
      expect(result.error?.issues.map((issue) => issue.message)).toEqual([
        M.teacherRequired,
      ]);
    },
  );

  it.each(["x y", "a;b", "é", "a".repeat(192)])(
    "refuses a teacher id that isn't one (%j)",
    (teacherId) => {
      expect(
        errorsOf({ ...GOOD, rows: [{ subjectId: "11", teacherId }] }),
      ).toEqual({ "rows.0.teacherId": M.teacherGone });
    },
  );

  it.each(["abc", "0", "-1", "1.5"])(
    "asks for a subject when the select holds %j",
    (subjectId) => {
      expect(
        errorsOf({ ...GOOD, rows: [{ subjectId, teacherId: TEACHER }] }),
      ).toEqual({ "rows.0.subjectId": "Subject is required" });
    },
  );

  it("caps a tampered request at 100 rows", () => {
    const rows = Array.from({ length: 101 }, (_, i) => ({
      subjectId: String(i + 1),
      teacherId: TEACHER,
    }));
    expect(errorsOf({ ...GOOD, rows })).toEqual({ rows: M.tooManyRows });
  });
});

const FACTS: SubjectAssignFacts = {
  classStatus: "ACTIVE",
  setupStatus: "ACTIVE",
  sectionStatus: "ACTIVE",
  sectionLinked: true,
  assignIdOfPair: null,
  subjects: [
    { id: 11, status: "ACTIVE" },
    { id: 12, status: "ACTIVE" },
  ],
  teachers: [{ id: TEACHER, role: "teacher", staffStatus: null }],
};
const EDITING = {
  assignId: 5,
  classId: 3,
  sectionId: 7,
  subjectIds: [11],
  teacherIds: [TEACHER],
};

describe("subjectAssignErrors", () => {
  it("lets a new pair in an active Class Setup through", () => {
    expect(subjectAssignErrors(PARSED, FACTS)).toBeNull();
  });

  it.each([
    ["the class is gone", { classStatus: null }],
    ["the class is inactive", { classStatus: "INACTIVE" }],
    ["the class has no setup", { setupStatus: null }],
    ["the class's setup is inactive", { setupStatus: "INACTIVE" }],
  ] as const)("refuses the class when %s", (_case, change) => {
    expect(subjectAssignErrors(PARSED, { ...FACTS, ...change })).toEqual({
      classId: M.classGone,
    });
  });

  it.each([
    ["the section is gone", { sectionStatus: null }],
    ["the section is inactive", { sectionStatus: "INACTIVE" }],
    ["the setup doesn't link the section", { sectionLinked: false }],
  ] as const)("refuses the section when %s", (_case, change) => {
    expect(subjectAssignErrors(PARSED, { ...FACTS, ...change })).toEqual({
      sectionId: M.sectionGone,
    });
  });

  it("refuses a second assign for the pair in the session (BR-A3)", () => {
    expect(
      subjectAssignErrors(PARSED, { ...FACTS, assignIdOfPair: 9 }),
    ).toEqual({ sectionId: M.alreadyAssigned });
  });

  it("lets an edit keep its own pair, even inactive meanwhile (BR-G2)", () => {
    expect(
      subjectAssignErrors(
        PARSED,
        {
          ...FACTS,
          classStatus: "INACTIVE",
          setupStatus: "INACTIVE",
          sectionStatus: "INACTIVE",
          assignIdOfPair: 5,
        },
        EDITING,
      ),
    ).toBeNull();
  });

  it("refuses an edit that moves onto another assign's pair", () => {
    expect(
      subjectAssignErrors(
        { ...PARSED, sectionId: 8 },
        { ...FACTS, assignIdOfPair: 9 },
        EDITING,
      ),
    ).toEqual({ sectionId: M.alreadyAssigned });
  });

  it("refuses an edit that changes the section of a class whose setup is inactive", () => {
    expect(
      subjectAssignErrors(
        { ...PARSED, sectionId: 8 },
        { ...FACTS, setupStatus: "INACTIVE" },
        EDITING,
      ),
    ).toEqual({ sectionId: M.sectionGone });
  });

  it("refuses a subject that is gone or inactive, unless the edit keeps it", () => {
    const facts: SubjectAssignFacts = {
      ...FACTS,
      subjects: [{ id: 11, status: "INACTIVE" }],
    };
    expect(subjectAssignErrors(PARSED, facts)).toEqual({
      [rowField(0, "subjectId")]: M.subjectGone,
      [rowField(1, "subjectId")]: M.subjectGone,
    });
    // The edited assign already has 11; 12 is gone.
    expect(subjectAssignErrors(PARSED, facts, EDITING)).toEqual({
      [rowField(1, "subjectId")]: M.subjectGone,
    });
  });

  it("refuses a teacher who is not a user with the Teacher role", () => {
    const rows = [
      { subjectId: 11, teacherId: "admin1" },
      { subjectId: 12, teacherId: "nobody" },
    ];
    expect(
      subjectAssignErrors(
        { ...PARSED, rows },
        {
          ...FACTS,
          teachers: [{ id: "admin1", role: "admin", staffStatus: null }],
        },
      ),
    ).toEqual({
      [rowField(0, "teacherId")]: M.teacherGone,
      [rowField(1, "teacherId")]: M.teacherGone,
    });
  });

  it("refuses inactive staff (BR-P6), unless the edited assign already has them", () => {
    const facts: SubjectAssignFacts = {
      ...FACTS,
      teachers: [{ id: TEACHER, role: "teacher", staffStatus: "INACTIVE" }],
    };
    expect(subjectAssignErrors(PARSED, facts)).toEqual({
      [rowField(0, "teacherId")]: M.teacherGone,
      [rowField(1, "teacherId")]: M.teacherGone,
    });
    expect(subjectAssignErrors(PARSED, facts, EDITING)).toBeNull();
    expect(
      subjectAssignErrors(PARSED, facts, { ...EDITING, teacherIds: [] }),
    ).toEqual({
      [rowField(0, "teacherId")]: M.teacherGone,
      [rowField(1, "teacherId")]: M.teacherGone,
    });
  });

  it("takes an active staff member like a teacher without a staff row", () => {
    const facts: SubjectAssignFacts = {
      ...FACTS,
      teachers: [{ id: TEACHER, role: "teacher", staffStatus: "ACTIVE" }],
    };
    expect(subjectAssignErrors(PARSED, facts)).toBeNull();
  });
});

describe("diffItems", () => {
  it("removes, retargets and creates by subject, keeping the ids that stay", () => {
    const saved = [
      { id: 1, subjectId: 11, teacherId: "a" },
      { id: 2, subjectId: 12, teacherId: "a" },
      { id: 3, subjectId: 13, teacherId: "b" },
    ];
    expect(
      diffItems(saved, [
        { subjectId: 13, teacherId: "b" },
        { subjectId: 12, teacherId: "c" },
        { subjectId: 14, teacherId: "a" },
      ]),
    ).toEqual({
      remove: [1],
      retarget: [{ id: 2, teacherId: "c" }],
      create: [{ subjectId: 14, teacherId: "a" }],
    });
  });

  it("changes nothing when the rows are the same", () => {
    expect(
      diffItems(
        [{ id: 1, subjectId: 11, teacherId: "a" }],
        [{ subjectId: 11, teacherId: "a" }],
      ),
    ).toEqual({ remove: [], retarget: [], create: [] });
  });
});

describe("subjectLabel", () => {
  it("names a subject with its code", () => {
    expect(subjectLabel("Physics", "104")).toBe("Physics (104)");
  });
});

/** The database facts of a good form: everything active and free. */
function goodDatabase(): void {
  db.schoolClass.findUnique.mockResolvedValue({
    status: "ACTIVE",
    classSetup: { status: "ACTIVE" },
  });
  db.section.findUnique.mockResolvedValue({ status: "ACTIVE" });
  db.classSetupSection.findFirst.mockResolvedValue({ sectionId: 7 });
  db.subjectAssign.findUnique.mockResolvedValue(null);
  db.subject.findMany.mockResolvedValue([
    { id: 11, status: "ACTIVE" },
    { id: 12, status: "ACTIVE" },
  ]);
  db.user.findMany.mockResolvedValue([{ id: TEACHER, role: "teacher" }]);
  db.classRoutine.findMany.mockResolvedValue([]);
  db.examRoutinePaper.findMany.mockResolvedValue([]);
  db.examAssign.findMany.mockResolvedValue([]);
  db.homework.findMany.mockResolvedValue([]);
  db.subjectAttendance.findMany.mockResolvedValue([]);
}

/** An exam paper of Three (B), the assign's class-section, as examPapersOf reads it. */
function paper(subjectId: number, subjectName: string, examType: string) {
  return {
    subjectId,
    subject: { name: subjectName },
    examRoutine: {
      examType: { name: examType },
      class: { name: "Three" },
      section: { name: "B" },
    },
  };
}

/** A period of Three (B), the assign's class-section, as routineOf reads it. */
function period(subjectId: number, subjectName: string, teacherId: string) {
  return {
    day: "SUN",
    timeScheduleId: 5,
    subjectId,
    teacherId,
    subject: { name: subjectName },
    class: { name: "Three" },
    section: { name: "B" },
  };
}

/** Samuel Turner's period in Four (A) at the same day and slot. */
const BUSY = {
  id: 77,
  day: "SUN",
  classId: 4,
  sectionId: 1,
  timeScheduleId: 5,
  teacherId: TEACHER,
  classRoomId: 2,
  class: { name: "Four" },
  section: { name: "A" },
  subject: { name: "Physics" },
  teacher: { name: "Samuel Turner" },
  classRoom: { roomNo: "101" },
  timeSchedule: { startTime: "12:00", endTime: "12:59" },
};

/**
 * The routine as the actions read it: the class-section's periods, and each
 * time the new teachers' periods are asked for, the next of `busy` (the last
 * one again after that).
 */
function routineDatabase(
  periods: ReturnType<typeof period>[],
  busy: (typeof BUSY)[][] = [[]],
): void {
  let asked = 0;
  db.classRoutine.findMany.mockImplementation(
    async (args: { where: { teacherId?: unknown } }) => {
      if (args.where.teacherId === undefined) return periods;
      const rows = busy[Math.min(asked, busy.length - 1)] ?? [];
      asked += 1;
      return rows;
    },
  );
}

/** The saved assign of Three (B): Physics (11) taught by old1. */
function savedAssign(): void {
  db.subjectAssign.findFirst.mockResolvedValue({
    classId: 3,
    sectionId: 7,
    items: [
      { id: 1, subjectId: 11, teacherId: "old1" },
      { id: 2, subjectId: 12, teacherId: TEACHER },
    ],
  });
  db.subjectAssign.findUnique.mockResolvedValue({ id: 5 });
}

function teacherIndexRace(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("unique", {
    code: "P2002",
    clientVersion: "test",
    meta: {
      driverAdapterError: {
        cause: { constraint: { index: "uq_routine_teacher_slot" } },
      },
    },
  });
}

function p2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("unique", {
    code: "P2002",
    clientVersion: "test",
  });
}

describe("subject assign actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
  });

  it("creates the assign and its rows in the working session", async () => {
    db.subjectAssign.create.mockResolvedValueOnce({ id: 21 });
    await expect(actions.createSubjectAssign(GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 21 },
    });
    expect(db.subjectAssign.create).toHaveBeenCalledWith({
      data: {
        sessionId: 4,
        classId: 3,
        sectionId: 7,
        status: "ACTIVE",
        items: { createMany: { data: PARSED.rows } },
      },
      select: { id: true },
    });
    expect(db.subjectAssign.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sessionId_classId_sectionId: {
            sessionId: 4,
            classId: 3,
            sectionId: 7,
          },
        },
      }),
    );
  });

  it("refuses to save when no session exists yet", async () => {
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    const result = await actions.createSubjectAssign(GOOD);
    expect(result).toEqual({
      ok: false,
      error: "No academic session is set up yet.",
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("sends the schema's messages back without touching the database", async () => {
    const result = await actions.createSubjectAssign({ ...GOOD, rows: [] });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { rows: M.rowsRequired },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a pair the session already has", async () => {
    db.subjectAssign.findUnique.mockResolvedValue({ id: 9 });
    const result = await actions.createSubjectAssign(GOOD);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { sectionId: M.alreadyAssigned },
    });
    expect(db.subjectAssign.create).not.toHaveBeenCalled();
  });

  it("explains a unique-index refusal (P2002) as the duplicate pair", async () => {
    db.subjectAssign.create.mockRejectedValueOnce(p2002());
    // The recheck after the failure sees the other tab's assign.
    db.subjectAssign.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 9 });
    const result = await actions.createSubjectAssign(GOOD);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { sectionId: M.alreadyAssigned },
    });
  });

  it("hides any other database error behind a plain message", async () => {
    db.subjectAssign.create.mockRejectedValueOnce(new Error("SQL boom"));
    await expect(actions.createSubjectAssign(GOOD)).resolves.toEqual({
      ok: false,
      error: "We couldn't save the subject assign. Please try again.",
    });
  });

  it("updates by subject: removes, retargets and adds rows in one transaction", async () => {
    db.subjectAssign.findFirst.mockResolvedValueOnce({
      classId: 3,
      sectionId: 7,
      items: [
        { id: 1, subjectId: 11, teacherId: "old1" },
        { id: 2, subjectId: 13, teacherId: TEACHER },
      ],
    });
    db.subjectAssign.findUnique.mockResolvedValue({ id: 5 });
    const result = await actions.updateSubjectAssign(5, GOOD);
    expect(result).toEqual({ ok: true, data: { id: 5 } });
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(db.subjectAssign.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5, sessionId: 4 } }),
    );
    expect(db.subjectAssignItem.deleteMany).toHaveBeenCalledWith({
      where: { subjectAssignId: 5, id: { in: [2] } },
    });
    expect(db.subjectAssignItem.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { teacherId: TEACHER },
    });
    expect(db.subjectAssignItem.createMany).toHaveBeenCalledWith({
      data: [{ subjectAssignId: 5, subjectId: 12, teacherId: TEACHER }],
    });
  });

  it("says an assign gone (or of another session) no longer exists", async () => {
    db.subjectAssign.findFirst.mockResolvedValueOnce(null);
    const result = await actions.updateSubjectAssign(5, GOOD);
    expect(result).toEqual({
      ok: false,
      error: "This subject assign no longer exists",
      code: "NOT_FOUND",
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("deletes only an assign of the working session", async () => {
    db.subjectAssign.deleteMany.mockResolvedValueOnce({ count: 1 });
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: true,
    });
    expect(db.subjectAssign.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [5] }, sessionId: 4 },
    });
  });

  it("says an assign already deleted no longer exists", async () => {
    db.subjectAssign.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(actions.deleteSubjectAssign(5)).resolves.toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("subject assign actions and the class routine", () => {
  const LEFT_BEHIND =
    "Chemistry is in the class routine of Three (B). Remove those periods first.";

  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
    savedAssign();
  });

  it("refuses to delete an assign whose class-section has periods", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    routineDatabase([
      period(12, "Chemistry", TEACHER),
      period(11, "Physics", "old1"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: false,
      // The first subject by name.
      error: LEFT_BEHIND,
      code: "IN_USE",
    });
    expect(db.classRoutine.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, classId: 3, sectionId: 7 },
      }),
    );
    expect(db.subjectAssign.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to remove a subject row that has periods, and writes nothing", async () => {
    routineDatabase([period(13, "Chemistry", TEACHER)]);
    db.subjectAssign.findFirst.mockResolvedValue({
      classId: 3,
      sectionId: 7,
      items: [{ id: 3, subjectId: 13, teacherId: TEACHER }],
    });
    // GOOD keeps 11 and 12, not 13.
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: LEFT_BEHIND,
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.subjectAssignItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move an assign with periods to another class-section", async () => {
    routineDatabase([period(12, "Chemistry", TEACHER)]);
    await expect(
      actions.updateSubjectAssign(5, { ...GOOD, sectionId: "8" }),
    ).resolves.toEqual({ ok: false, error: LEFT_BEHIND });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("moves a subject's periods to its new teacher, in the same transaction", async () => {
    routineDatabase([period(11, "Physics", "old1")]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 5 },
    });
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(db.classRoutine.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, teacherId: { in: [TEACHER] } },
      }),
    );
    expect(db.classRoutine.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { sessionId: 4, classId: 3, sectionId: 7, subjectId: 11 },
      data: { teacherId: TEACHER },
    });
    expect(revalidatePath).toHaveBeenCalledWith(
      "/admin/routines/class-routine",
      "layout",
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      "/dashboard/class-routine",
      "layout",
    );
  });

  it("leaves the periods alone when no teacher changes", async () => {
    routineDatabase([period(12, "Chemistry", TEACHER)]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toMatchObject({
      ok: true,
    });
    expect(db.classRoutine.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a new teacher who already has a class then, under that row's Teacher", async () => {
    routineDatabase([period(11, "Physics", "old1")], [[BUSY]]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.0.teacherId":
          "Samuel Turner already has a class on Sunday at 12:00 – 12:59 (Four (A)).",
      },
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.classRoutine.updateMany).not.toHaveBeenCalled();
  });

  it("names the clash when the teacher index refuses the move (P2002)", async () => {
    // Free when checked; the other period lands before the write.
    routineDatabase([period(11, "Physics", "old1")], [[], [BUSY]]);
    db.classRoutine.updateMany.mockRejectedValueOnce(teacherIndexRace());
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toMatchObject({
      ok: false,
      fieldErrors: {
        "rows.0.teacherId":
          "Samuel Turner already has a class on Sunday at 12:00 – 12:59 (Four (A)).",
      },
    });
  });

  it("says the slot was just taken when the recheck can't name it", async () => {
    routineDatabase([period(11, "Physics", "old1")]);
    db.classRoutine.updateMany.mockRejectedValueOnce(teacherIndexRace());
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: "This slot was just taken. Refresh and try again.",
    });
  });
});

describe("subject assign actions and the exam routine (BR-R4)", () => {
  const IN_EXAM =
    "Chemistry is in the Final Exam routine of Three (B). Remove it there first.";

  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
    savedAssign();
  });

  it("refuses to delete an assign whose class-section has exam papers", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.examRoutinePaper.findMany.mockResolvedValue([
      paper(13, "Physics", "Mid Term Exam"),
      paper(12, "Chemistry", "Final Exam"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: false,
      // The first subject by name.
      error: IN_EXAM,
      code: "IN_USE",
    });
    expect(db.examRoutinePaper.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, classId: 3, sectionId: 7 },
      }),
    );
    expect(db.subjectAssign.deleteMany).not.toHaveBeenCalled();
  });

  it("names the class routine first when both use the class-section", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    routineDatabase([period(11, "Physics", "old1")]);
    db.examRoutinePaper.findMany.mockResolvedValue([
      paper(12, "Chemistry", "Final Exam"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toMatchObject({
      error:
        "Physics is in the class routine of Three (B). Remove those periods first.",
    });
  });

  it("refuses to remove a subject row that has exam papers, and writes nothing", async () => {
    db.examRoutinePaper.findMany.mockResolvedValue([
      paper(13, "Chemistry", "Final Exam"),
    ]);
    db.subjectAssign.findFirst.mockResolvedValue({
      classId: 3,
      sectionId: 7,
      items: [{ id: 3, subjectId: 13, teacherId: TEACHER }],
    });
    // GOOD keeps 11 and 12, not 13.
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: IN_EXAM,
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.subjectAssignItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move an assign with exam papers to another class-section", async () => {
    db.examRoutinePaper.findMany.mockResolvedValue([
      paper(12, "Chemistry", "Final Exam"),
    ]);
    await expect(
      actions.updateSubjectAssign(5, { ...GOOD, sectionId: "8" }),
    ).resolves.toEqual({ ok: false, error: IN_EXAM });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("saves an edit that keeps every subject with papers", async () => {
    db.examRoutinePaper.findMany.mockResolvedValue([
      paper(12, "Chemistry", "Final Exam"),
    ]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 5 },
    });
    expect(db.subjectAssign.update).toHaveBeenCalled();
  });
});

describe("subject assign actions and exam assigns (BR-G3)", () => {
  const HAS_ASSIGNS =
    "Chemistry has exam assigns in Three (B). Delete them first.";

  /** A subject with exam assigns of Three (B), as examAssignsOf reads it. */
  function assigned(subjectId: number, subjectName: string) {
    return {
      subjectId,
      subject: { name: subjectName },
      class: { name: "Three" },
      section: { name: "B" },
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
    savedAssign();
  });

  it("refuses to delete an assign whose class-section has exam assigns", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.examAssign.findMany.mockResolvedValue([
      assigned(13, "Physics"),
      assigned(12, "Chemistry"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: false,
      // The first subject by name.
      error: HAS_ASSIGNS,
      code: "IN_USE",
    });
    expect(db.examAssign.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, classId: 3, sectionId: 7 },
      }),
    );
    expect(db.subjectAssign.deleteMany).not.toHaveBeenCalled();
  });

  it("names the exam routine first when both use the class-section", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.examRoutinePaper.findMany.mockResolvedValue([
      {
        subjectId: 11,
        subject: { name: "Physics" },
        examRoutine: {
          examType: { name: "Final Exam" },
          class: { name: "Three" },
          section: { name: "B" },
        },
      },
    ]);
    db.examAssign.findMany.mockResolvedValue([assigned(12, "Chemistry")]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toMatchObject({
      error:
        "Physics is in the Final Exam routine of Three (B). Remove it there first.",
    });
  });

  it("refuses to remove a subject row that has exam assigns, and writes nothing", async () => {
    db.examAssign.findMany.mockResolvedValue([assigned(13, "Chemistry")]);
    db.subjectAssign.findFirst.mockResolvedValue({
      classId: 3,
      sectionId: 7,
      items: [{ id: 3, subjectId: 13, teacherId: TEACHER }],
    });
    // GOOD keeps 11 and 12, not 13.
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: HAS_ASSIGNS,
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.subjectAssignItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move an assign with exam assigns to another class-section", async () => {
    db.examAssign.findMany.mockResolvedValue([assigned(12, "Chemistry")]);
    await expect(
      actions.updateSubjectAssign(5, { ...GOOD, sectionId: "8" }),
    ).resolves.toEqual({ ok: false, error: HAS_ASSIGNS });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("saves an edit that keeps every subject with exam assigns", async () => {
    db.examAssign.findMany.mockResolvedValue([assigned(12, "Chemistry")]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 5 },
    });
    expect(db.subjectAssign.update).toHaveBeenCalled();
  });
});

describe("subject assign actions and homework (BR-G3)", () => {
  const HAS_HOMEWORK = "Chemistry has homework in Three (B). Delete it first.";

  /** A subject with homework of Three (B), as homeworkSubjectsOf reads it. */
  function withHomework(subjectId: number, subjectName: string) {
    return {
      subjectId,
      subject: { name: subjectName },
      class: { name: "Three" },
      section: { name: "B" },
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
    savedAssign();
  });

  it("refuses to delete an assign whose class-section has homework", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.homework.findMany.mockResolvedValue([
      withHomework(13, "Physics"),
      withHomework(12, "Chemistry"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: false,
      // The first subject by name.
      error: HAS_HOMEWORK,
      code: "IN_USE",
    });
    // Only this session's homework counts.
    expect(db.homework.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, classId: 3, sectionId: 7 },
      }),
    );
    expect(db.subjectAssign.deleteMany).not.toHaveBeenCalled();
  });

  it("names exam assigns first when both use the class-section", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.examAssign.findMany.mockResolvedValue([withHomework(11, "Physics")]);
    db.homework.findMany.mockResolvedValue([withHomework(12, "Chemistry")]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toMatchObject({
      error: "Physics has exam assigns in Three (B). Delete them first.",
    });
  });

  it("refuses to remove a subject row that has homework, and writes nothing", async () => {
    db.homework.findMany.mockResolvedValue([withHomework(13, "Chemistry")]);
    db.subjectAssign.findFirst.mockResolvedValue({
      classId: 3,
      sectionId: 7,
      items: [{ id: 3, subjectId: 13, teacherId: TEACHER }],
    });
    // GOOD keeps 11 and 12, not 13.
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: HAS_HOMEWORK,
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.subjectAssignItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move an assign with homework to another class-section", async () => {
    db.homework.findMany.mockResolvedValue([withHomework(12, "Chemistry")]);
    await expect(
      actions.updateSubjectAssign(5, { ...GOOD, sectionId: "8" }),
    ).resolves.toEqual({ ok: false, error: HAS_HOMEWORK });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("saves an edit that keeps every subject with homework", async () => {
    db.homework.findMany.mockResolvedValue([withHomework(12, "Chemistry")]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 5 },
    });
    expect(db.subjectAssign.update).toHaveBeenCalled();
  });
});

describe("subject assign actions and subject attendance (BR-G3)", () => {
  const HAS_ATTENDANCE =
    "Chemistry has subject attendance in Three (B) and can't be removed.";

  /** A subject with subject attendance of Three (B), as subjectAttendanceOf reads it. */
  function withAttendance(subjectId: number, subjectName: string) {
    return {
      subjectId,
      subject: { name: subjectName },
      class: { name: "Three" },
      section: { name: "B" },
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    db.$transaction.mockImplementation(
      (run: (tx: typeof db) => Promise<unknown>) => run(db),
    );
    vi.mocked(getWorkingSession).mockResolvedValue({ id: 4, name: "2026" });
    goodDatabase();
    savedAssign();
  });

  it("refuses to delete an assign whose class-section has subject attendance", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.subjectAttendance.findMany.mockResolvedValue([
      withAttendance(13, "Physics"),
      withAttendance(12, "Chemistry"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toEqual({
      ok: false,
      // The first subject by name.
      error: HAS_ATTENDANCE,
      code: "IN_USE",
    });
    // Only this session's attendance counts.
    expect(db.subjectAttendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 4, classId: 3, sectionId: 7 },
      }),
    );
    expect(db.subjectAssign.deleteMany).not.toHaveBeenCalled();
  });

  it("names homework first when both use the class-section", async () => {
    db.subjectAssign.findFirst.mockResolvedValue({ classId: 3, sectionId: 7 });
    db.homework.findMany.mockResolvedValue([withAttendance(11, "Physics")]);
    db.subjectAttendance.findMany.mockResolvedValue([
      withAttendance(12, "Chemistry"),
    ]);
    await expect(actions.deleteSubjectAssign(5)).resolves.toMatchObject({
      error: "Physics has homework in Three (B). Delete it first.",
    });
  });

  it("refuses to remove a subject row that has subject attendance, and writes nothing", async () => {
    db.subjectAttendance.findMany.mockResolvedValue([
      withAttendance(13, "Chemistry"),
    ]);
    db.subjectAssign.findFirst.mockResolvedValue({
      classId: 3,
      sectionId: 7,
      items: [{ id: 3, subjectId: 13, teacherId: TEACHER }],
    });
    // GOOD keeps 11 and 12, not 13.
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: false,
      error: HAS_ATTENDANCE,
    });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
    expect(db.subjectAssignItem.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to move an assign with subject attendance to another class-section", async () => {
    db.subjectAttendance.findMany.mockResolvedValue([
      withAttendance(12, "Chemistry"),
    ]);
    await expect(
      actions.updateSubjectAssign(5, { ...GOOD, sectionId: "8" }),
    ).resolves.toEqual({ ok: false, error: HAS_ATTENDANCE });
    expect(db.subjectAssign.update).not.toHaveBeenCalled();
  });

  it("saves an edit that keeps every subject with subject attendance", async () => {
    db.subjectAttendance.findMany.mockResolvedValue([
      withAttendance(12, "Chemistry"),
    ]);
    await expect(actions.updateSubjectAssign(5, GOOD)).resolves.toEqual({
      ok: true,
      data: { id: 5 },
    });
    expect(db.subjectAssign.update).toHaveBeenCalled();
  });
});
