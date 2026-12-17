// A-16/A-17, T-06/T-07 Exam Routine actions, and the student's read (S-05),
// against an in-memory stand-in for the database: BR-R4 rules 1–5 found by
// query and, when a write races past the check, by the unique indexes
// (P2002); a save is all or nothing; an edit replaces its papers and
// rewrites their copies; the session is the working one; the role is admin
// or teacher (OQ-3).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
  teacherExamRoutineScope: vi.fn(() => ({})),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type Status = "ACTIVE" | "INACTIVE";
type Routine = {
  id: number;
  sessionId: number;
  classId: number;
  sectionId: number;
  examTypeId: number;
  examDate: Date;
};
type Paper = {
  id: number;
  examRoutineId: number;
  subjectId: number;
  timeScheduleId: number;
  classRoomId: number;
  sessionId: number;
  classId: number;
  sectionId: number;
  examTypeId: number;
  examDate: Date;
};
type NewPaper = Omit<Paper, "id" | "examRoutineId">;
type Where = Record<string, unknown>;

const NAMES = vi.hoisted(() => ({
  classes: { 1: "ZZ Test Class 1", 3: "Four" } as Record<number, string>,
  sections: { 1: "ZZ A", 2: "ZZ B", 3: "A" } as Record<number, string>,
  subjects: { 1: "ZZ Sub 1", 2: "ZZ Sub 2", 3: "ZZ Sub 3" } as Record<
    number,
    string
  >,
}));

const store = vi.hoisted(() => ({
  routines: [] as Routine[],
  papers: [] as Paper[],
  nextId: 1,
  /** Class Setup links of class 1. */
  linked: [1, 2],
  examTypes: [] as { id: number; name: string; status: Status }[],
  assigns: {} as Record<string, { status: Status; subjectIds: number[] }>,
  subjectStatus: {} as Record<number, Status>,
  rooms: [] as { id: number; roomNo: string; status: Status }[],
  slots: [] as {
    id: number;
    type: "CLASS" | "EXAM";
    status: Status;
    startTime: string;
    endTime: string;
  }[],
  enrollments: [] as {
    userId: string;
    sessionId: number;
    classId: number;
    sectionId: number;
  }[],
  /** Another user's write landing between the check and this write. */
  beforeWrite: null as null | (() => void),
  /** ...and gone again before the action looks a second time. */
  afterRefusal: null as null | (() => void),
}));

const db = vi.hoisted(() => {
  /** Ids of the rows another user wrote: committed, whatever happens here. */
  const external = new Set<number>();
  const time = (date: Date) => date.getTime();
  const ROUTINE_UNIQUE: [string, (r: Omit<Routine, "id">) => string][] = [
    [
      "uq_exam_routine_day",
      (r) =>
        `${r.sessionId}|${r.classId}|${r.sectionId}|${r.examTypeId}|${time(r.examDate)}`,
    ],
  ];
  const PAPER_UNIQUE: [string, (p: Omit<Paper, "id">) => string][] = [
    ["uq_paper_routine_slot", (p) => `${p.examRoutineId}|${p.timeScheduleId}`],
    [
      "uq_paper_exam_subject",
      (p) =>
        `${p.sessionId}|${p.classId}|${p.sectionId}|${p.examTypeId}|${p.subjectId}`,
    ],
    [
      "uq_paper_room_slot",
      (p) => `${time(p.examDate)}|${p.timeScheduleId}|${p.classRoomId}`,
    ],
    [
      "uq_paper_class_slot",
      (p) =>
        `${p.classId}|${p.sectionId}|${time(p.examDate)}|${p.timeScheduleId}`,
    ],
  ];
  /** What MariaDB does: refuse the row a unique index already has. */
  async function guard<T extends { id?: number }>(
    rows: T[],
    row: Omit<T, "id">,
    indexes: [string, (r: Omit<T, "id">) => string][],
    exceptId?: number,
  ) {
    const { Prisma: P } = await import("@/generated/prisma/client");
    for (const [index, key] of indexes) {
      if (rows.some((r) => r.id !== exceptId && key(r) === key(row))) {
        store.afterRefusal?.();
        throw new P.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "7.10.1",
          meta: {
            driverAdapterError: {
              name: "DriverAdapterError",
              cause: {
                originalCode: "1062",
                kind: "UniqueConstraintViolation",
                constraint: { index },
              },
            },
          },
        });
      }
    }
  }
  /** Prisma's `where` for the plain fields the actions use, with `not`. */
  function matches(row: Record<string, unknown>, where: Where): boolean {
    return Object.entries(where).every(([key, wanted]) => {
      const value = row[key];
      if (wanted instanceof Date) {
        return value instanceof Date && time(value) === time(wanted);
      }
      if (wanted !== null && typeof wanted === "object" && "not" in wanted) {
        return value !== (wanted as { not: unknown }).not;
      }
      return value === wanted;
    });
  }
  function hook() {
    const write = store.beforeWrite;
    store.beforeWrite = null;
    write?.();
  }
  const routineOf = (id: number) => store.routines.find((r) => r.id === id);
  const slotOf = (id: number) => store.slots.find((s) => s.id === id);
  const roomNo = (id: number) =>
    store.rooms.find((room) => room.id === id)?.roomNo ?? "?";
  const typeName = (id: number) =>
    store.examTypes.find((type) => type.id === id)?.name ?? "?";

  async function addPapers(routineId: number, data: NewPaper[]) {
    for (const row of data) {
      const paper = { examRoutineId: routineId, ...row };
      await guard(store.papers, paper, PAPER_UNIQUE);
      store.papers.push({ id: store.nextId++, ...paper });
    }
  }
  /** A paper as OTHER_PAPER_SELECT and the sheet read it. */
  function joined(paper: Paper) {
    const routine = routineOf(paper.examRoutineId);
    return {
      ...paper,
      subject: { name: NAMES.subjects[paper.subjectId] },
      classRoom: { roomNo: roomNo(paper.classRoomId) },
      timeSchedule: slotOf(paper.timeScheduleId),
      examRoutine: {
        class: { name: NAMES.classes[routine?.classId ?? 0] },
        section: { name: NAMES.sections[routine?.sectionId ?? 0] },
        examType: { name: typeName(routine?.examTypeId ?? 0) },
      },
    };
  }

  const prisma = {
    schoolClass: {
      findUnique: vi.fn(
        async (args: {
          where: { id: number };
          select: {
            classSetup: {
              select: { sections: { where: { sectionId: number } } };
            };
          };
        }) => {
          const name = NAMES.classes[args.where.id];
          if (!name) return null;
          const sectionId =
            args.select.classSetup.select.sections.where.sectionId;
          return {
            name,
            status: "ACTIVE",
            classSetup: {
              status: "ACTIVE",
              sections: store.linked.includes(sectionId) ? [{ sectionId }] : [],
            },
          };
        },
      ),
    },
    section: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const name = NAMES.sections[where.id];
        return name ? { name, status: "ACTIVE" } : null;
      }),
    },
    examType: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: number } }) =>
          store.examTypes.find((type) => type.id === where.id) ?? null,
      ),
    },
    subjectAssign: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: {
            sessionId_classId_sectionId: { classId: number; sectionId: number };
          };
        }) => {
          const { classId, sectionId } = where.sessionId_classId_sectionId;
          const assign = store.assigns[`${classId}:${sectionId}`];
          if (!assign) return null;
          return {
            status: assign.status,
            items: assign.subjectIds.map((subjectId) => ({
              subjectId,
              subject: {
                name: NAMES.subjects[subjectId],
                status: store.subjectStatus[subjectId] ?? "ACTIVE",
              },
            })),
          };
        },
      ),
    },
    timeSchedule: { findMany: vi.fn(async () => store.slots) },
    classRoom: { findMany: vi.fn(async () => store.rooms) },
    studentEnrollment: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { sessionId: number; student: { userId: string } };
        }) => {
          const found = store.enrollments.find(
            (e) =>
              e.sessionId === where.sessionId &&
              e.userId === where.student.userId,
          );
          return found
            ? { classId: found.classId, sectionId: found.sectionId }
            : null;
        },
      ),
    },
    examRoutine: {
      findFirst: vi.fn(async ({ where }: { where: Where }) => {
        const routine = store.routines.find((r) => matches(r, where));
        if (!routine) return null;
        return {
          ...routine,
          papers: store.papers.filter((p) => p.examRoutineId === routine.id),
        };
      }),
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        store.routines
          .filter((r) => matches(r, where))
          .map((r) => ({
            ...r,
            class: { name: NAMES.classes[r.classId] },
            section: { name: NAMES.sections[r.sectionId] },
            examType: { name: typeName(r.examTypeId) },
            papers: store.papers
              .filter((p) => p.examRoutineId === r.id)
              .map(joined),
          })),
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<Routine, "id"> & {
            papers: { createMany: { data: NewPaper[] } };
          };
        }) => {
          hook();
          const { papers, ...fields } = data;
          await guard(store.routines, fields, ROUTINE_UNIQUE);
          const routine = { id: store.nextId++, ...fields };
          store.routines.push(routine);
          await addPapers(routine.id, papers.createMany.data);
          return { id: routine.id };
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: number };
          data: Omit<Routine, "id" | "sessionId"> & {
            papers: { createMany: { data: NewPaper[] } };
          };
        }) => {
          hook();
          const routine = routineOf(where.id);
          if (!routine) throw new Error("not found");
          const { papers, ...fields } = data;
          await guard(
            store.routines,
            { ...routine, ...fields },
            ROUTINE_UNIQUE,
            routine.id,
          );
          Object.assign(routine, fields);
          await addPapers(routine.id, papers.createMany.data);
          return routine;
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: number } }) => {
        // ON DELETE RESTRICT: its papers must be gone first.
        if (store.papers.some((p) => p.examRoutineId === where.id)) {
          throw new Error("foreign key: papers remain");
        }
        store.routines = store.routines.filter((r) => r.id !== where.id);
        return { id: where.id };
      }),
    },
    examRoutinePaper: {
      findMany: vi.fn(async ({ where }: { where: Where }) =>
        store.papers.filter((p) => matches(p, where)).map(joined),
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: { examRoutineId: number } }) => {
          const before = store.papers.length;
          store.papers = store.papers.filter(
            (p) => p.examRoutineId !== where.examRoutineId,
          );
          return { count: before - store.papers.length };
        },
      ),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (work: (tx: typeof prisma) => Promise<unknown>) => {
      // All or nothing, as the database's transaction is; another user's
      // committed rows (written by the beforeWrite hook) stay.
      const routines = store.routines.map((r) => ({ ...r }));
      const papers = store.papers.map((p) => ({ ...p }));
      try {
        return await work(prisma);
      } catch (error) {
        const kept = (id: number, before: { id: number }[]) =>
          external.has(id) && !before.some((row) => row.id === id);
        store.routines = [
          ...routines,
          ...store.routines.filter((r) => kept(r.id, routines)),
        ];
        store.papers = [
          ...papers,
          ...store.papers.filter((p) => kept(p.id, papers)),
        ];
        throw error;
      }
    },
  );
  return Object.assign(prisma, { external });
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const { getWorkingSession } = await import("@/lib/session");
const actions = await import("@/features/routines/exam-routine/actions");
const queries = await import("@/features/routines/exam-routine/queries");

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** A routine saved by someone else, with its papers. */
function savedRoutine(
  over: Partial<Omit<Routine, "id" | "examDate">> & { examDate?: string },
  papers: { subjectId: number; timeScheduleId: number; classRoomId: number }[],
  opts: { external?: boolean } = {},
): Routine {
  const routine: Routine = {
    id: store.nextId++,
    sessionId: 1,
    classId: 1,
    sectionId: 1,
    examTypeId: 7,
    ...over,
    examDate: day(over.examDate ?? "2026-11-22"),
  };
  store.routines.push(routine);
  if (opts.external) db.external.add(routine.id);
  for (const row of papers) {
    const paper: Paper = {
      id: store.nextId++,
      examRoutineId: routine.id,
      ...row,
      sessionId: routine.sessionId,
      classId: routine.classId,
      sectionId: routine.sectionId,
      examTypeId: routine.examTypeId,
      examDate: routine.examDate,
    };
    store.papers.push(paper);
    if (opts.external) db.external.add(paper.id);
  }
  return routine;
}

/** The Add page: ZZ Test Exam for ZZ A on 22 Nov 2026, two papers. */
const NEW = {
  classId: "1",
  sectionId: "1",
  examTypeId: "7",
  examDate: "2026-11-22",
  rows: [
    { subjectId: "1", timeScheduleId: "10", classRoomId: "200" },
    { subjectId: "2", timeScheduleId: "11", classRoomId: "201" },
  ],
};

const RACE = "This time was just taken. Refresh and try again.";

beforeEach(() => {
  vi.clearAllMocks();
  store.routines = [];
  store.papers = [];
  store.nextId = 1;
  store.linked = [1, 2];
  store.examTypes = [
    { id: 7, name: "ZZ Test Exam", status: "ACTIVE" },
    { id: 8, name: "ZZ Test Exam 2", status: "ACTIVE" },
    { id: 9, name: "ZZ Old Exam", status: "INACTIVE" },
  ];
  store.assigns = {
    "1:1": { status: "ACTIVE", subjectIds: [1, 2, 3] },
    "1:2": { status: "ACTIVE", subjectIds: [1, 2, 3] },
  };
  store.subjectStatus = {};
  store.rooms = [
    { id: 200, roomNo: "ZZ-R1", status: "ACTIVE" },
    { id: 201, roomNo: "ZZ-R2", status: "ACTIVE" },
    { id: 202, roomNo: "ZZ-R0", status: "INACTIVE" },
  ];
  store.slots = [
    {
      id: 10,
      type: "EXAM",
      status: "ACTIVE",
      startTime: "10:00",
      endTime: "10:59",
    },
    {
      id: 11,
      type: "EXAM",
      status: "ACTIVE",
      startTime: "11:00",
      endTime: "11:59",
    },
    {
      id: 12,
      type: "EXAM",
      status: "ACTIVE",
      startTime: "12:00",
      endTime: "12:59",
    },
    {
      id: 20,
      type: "CLASS",
      status: "ACTIVE",
      startTime: "08:00",
      endTime: "08:59",
    },
  ];
  store.enrollments = [];
  store.beforeWrite = null;
  store.afterRefusal = null;
  db.external.clear();
});

describe("createExamRoutine", () => {
  it("saves the routine and its papers, with the copies, in the working session", async () => {
    const result = await actions.createExamRoutine({ ...NEW, sessionId: 99 });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(store.routines).toEqual([
      {
        id: 1,
        sessionId: 1,
        classId: 1,
        sectionId: 1,
        examTypeId: 7,
        examDate: day("2026-11-22"),
      },
    ]);
    const copies = {
      examRoutineId: 1,
      sessionId: 1,
      classId: 1,
      sectionId: 1,
      examTypeId: 7,
      examDate: day("2026-11-22"),
    };
    expect(store.papers).toEqual([
      { id: 2, ...copies, subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
      { id: 3, ...copies, subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(
      "/admin/routines/exam-routine",
      "layout",
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      "/teacher/routines/exam-routine",
      "layout",
    );
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/exam-routine");
  });

  it("returns the schema's messages before touching the database", async () => {
    const result = await actions.createExamRoutine({
      ...NEW,
      rows: [
        { subjectId: "1", timeScheduleId: "10", classRoomId: "200" },
        { subjectId: "2", timeScheduleId: "10", classRoomId: "" },
      ],
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.1.classRoomId": "Room is required",
        "rows.1.timeScheduleId": "Each time can be used once on this date",
      },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("needs a working session", async () => {
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    const result = await actions.createExamRoutine(NEW);
    expect(result.ok).toBe(false);
    expect(store.routines).toEqual([]);
  });

  it("rule 1: refuses a second routine of the exam on a date, under Date", async () => {
    savedRoutine({}, [{ subjectId: 3, timeScheduleId: 12, classRoomId: 201 }]);
    const result = await actions.createExamRoutine(NEW);
    const message =
      "ZZ Test Class 1 (ZZ A) already has a ZZ Test Exam routine on 22 Nov 2026. Edit that one instead.";
    expect(result).toEqual({
      ok: false,
      error: message,
      fieldErrors: { examDate: message },
    });
    expect(store.routines).toHaveLength(1);
  });

  it("rule 3: refuses a subject the exam already has on another date", async () => {
    savedRoutine({ examDate: "2026-11-23" }, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
    ]);
    const result = await actions.createExamRoutine(NEW);
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.0.subjectId":
          "ZZ Sub 1 is already in the ZZ Test Exam of ZZ Test Class 1 (ZZ A) on 23 Nov 2026.",
      },
    });
    expect(store.routines).toHaveLength(1);
  });

  it("rule 4: refuses a room booked at that date and time", async () => {
    savedRoutine({ sectionId: 2 }, [
      { subjectId: 3, timeScheduleId: 10, classRoomId: 200 },
    ]);
    const result = await actions.createExamRoutine(NEW);
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.0.classRoomId":
          "Room ZZ-R1 is already booked on 22 Nov 2026 at 10:00 – 10:59 (ZZ Test Class 1 (ZZ B), ZZ Test Exam).",
      },
    });
  });

  it("rule 5: refuses a class-section's second paper at a date and time, across exam types", async () => {
    savedRoutine({ examTypeId: 8 }, [
      { subjectId: 3, timeScheduleId: 11, classRoomId: 200 },
    ]);
    const result = await actions.createExamRoutine(NEW);
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.1.timeScheduleId":
          "ZZ Test Class 1 (ZZ A) already has ZZ Sub 3 (ZZ Test Exam 2) on 22 Nov 2026 at 11:00 – 11:59.",
      },
    });
  });

  it("refuses an inactive exam type, a Class slot and a subject outside the Subject Assign", async () => {
    expect(
      await actions.createExamRoutine({ ...NEW, examTypeId: "9" }),
    ).toMatchObject({
      fieldErrors: {
        examTypeId: "The selected exam type is no longer available",
      },
    });
    expect(
      await actions.createExamRoutine({
        ...NEW,
        rows: [{ subjectId: "1", timeScheduleId: "20", classRoomId: "200" }],
      }),
    ).toMatchObject({
      fieldErrors: {
        "rows.0.timeScheduleId": "The selected time is no longer available",
      },
    });
    store.assigns["1:1"] = { status: "ACTIVE", subjectIds: [2] };
    expect(
      await actions.createExamRoutine({
        ...NEW,
        rows: [{ subjectId: "1", timeScheduleId: "10", classRoomId: "200" }],
      }),
    ).toMatchObject({
      fieldErrors: {
        "rows.0.subjectId":
          "This subject is not in the Subject Assign of ZZ Test Class 1 (ZZ A).",
      },
    });
    expect(store.routines).toEqual([]);
  });

  it("refuses a section the Class Setup no longer links", async () => {
    store.linked = [2];
    expect(await actions.createExamRoutine(NEW)).toMatchObject({
      fieldErrors: { sectionId: "The selected section is no longer available" },
    });
  });

  it("names a clash written after its check (rule 1 by its index), saving nothing", async () => {
    store.beforeWrite = () => savedRoutine({}, [], { external: true });
    const result = await actions.createExamRoutine(NEW);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        examDate:
          "ZZ Test Class 1 (ZZ A) already has a ZZ Test Exam routine on 22 Nov 2026. Edit that one instead.",
      },
    });
    expect(store.routines).toHaveLength(1);
    expect(store.papers).toEqual([]);
  });

  it("names a room taken after its check (rule 4 by its index), saving nothing", async () => {
    store.beforeWrite = () =>
      savedRoutine(
        { sectionId: 2 },
        [{ subjectId: 3, timeScheduleId: 11, classRoomId: 201 }],
        { external: true },
      );
    const result = await actions.createExamRoutine(NEW);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        "rows.1.classRoomId": expect.stringContaining(
          "Room ZZ-R2 is already booked",
        ),
      },
    });
    // The new routine and its first paper were undone with the transaction.
    expect(store.routines.map((r) => r.sectionId)).toEqual([2]);
    expect(store.papers).toHaveLength(1);
  });

  it.each([
    [
      "uq_paper_exam_subject",
      { examDate: "2026-11-23" },
      { subjectId: 1, timeScheduleId: 12, classRoomId: 202 },
    ],
    [
      "uq_paper_room_slot",
      { sectionId: 2 },
      { subjectId: 3, timeScheduleId: 10, classRoomId: 200 },
    ],
    [
      "uq_paper_class_slot",
      { examTypeId: 8 },
      { subjectId: 3, timeScheduleId: 10, classRoomId: 202 },
    ],
  ] as const)(
    "tells a race the check can't see again (%s) as 'just taken'",
    async (_index, over, paper) => {
      let theirs: Routine | null = null;
      store.beforeWrite = () => {
        theirs = savedRoutine(over, [paper], { external: true });
      };
      store.afterRefusal = () => {
        const gone = theirs?.id;
        store.papers = store.papers.filter((p) => p.examRoutineId !== gone);
        store.routines = store.routines.filter((r) => r.id !== gone);
        db.external.clear();
      };
      const result = await actions.createExamRoutine(NEW);
      expect(result).toEqual({ ok: false, error: RACE });
      expect(store.routines).toEqual([]);
      expect(store.papers).toEqual([]);
    },
  );

  it("puts a race on rule 1's index under Date", async () => {
    let theirs: Routine | null = null;
    store.beforeWrite = () => {
      theirs = savedRoutine({}, [], { external: true });
    };
    store.afterRefusal = () => {
      store.routines = store.routines.filter((r) => r.id !== theirs?.id);
      db.external.clear();
    };
    expect(await actions.createExamRoutine(NEW)).toEqual({
      ok: false,
      error: RACE,
      fieldErrors: { examDate: RACE },
    });
  });
});

describe("updateExamRoutine", () => {
  it("replaces the papers, and a new date rewrites every paper's copies", async () => {
    const routine = savedRoutine({}, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
      { subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
    ]);
    const result = await actions.updateExamRoutine(routine.id, {
      ...NEW,
      examDate: "2026-11-25",
      rows: [
        { subjectId: "1", timeScheduleId: "10", classRoomId: "201" },
        { subjectId: "3", timeScheduleId: "12", classRoomId: "200" },
      ],
    });
    expect(result).toEqual({ ok: true, data: { id: routine.id } });
    expect(store.routines).toEqual([
      { ...routine, examDate: day("2026-11-25") },
    ]);
    expect(
      store.papers.map((p) => [
        p.subjectId,
        p.timeScheduleId,
        p.classRoomId,
        p.examDate,
      ]),
    ).toEqual([
      [1, 10, 201, day("2026-11-25")],
      [3, 12, 200, day("2026-11-25")],
    ]);
    expect(store.papers.every((p) => p.examRoutineId === routine.id)).toBe(
      true,
    );
  });

  it("can save a routine unchanged: its own papers don't clash with it", async () => {
    const routine = savedRoutine({}, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
      { subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
    ]);
    expect((await actions.updateExamRoutine(routine.id, NEW)).ok).toBe(true);
    expect(store.papers).toHaveLength(2);
  });

  it("keeps an inactive exam type and room the routine already has", async () => {
    const routine = savedRoutine({ examTypeId: 9 }, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 202 },
    ]);
    const kept = {
      ...NEW,
      examTypeId: "9",
      rows: [{ subjectId: "1", timeScheduleId: "10", classRoomId: "202" }],
    };
    expect((await actions.updateExamRoutine(routine.id, kept)).ok).toBe(true);
    // A new inactive room is still refused.
    const other = savedRoutine({ examDate: "2026-11-30" }, [
      { subjectId: 2, timeScheduleId: 10, classRoomId: 200 },
    ]);
    expect(
      await actions.updateExamRoutine(other.id, {
        ...NEW,
        examDate: "2026-11-30",
        rows: [{ subjectId: "2", timeScheduleId: "10", classRoomId: "202" }],
      }),
    ).toMatchObject({
      fieldErrors: {
        "rows.0.classRoomId": "The selected room is no longer available",
      },
    });
  });

  it("rule 1: refuses moving onto a date the exam already has", async () => {
    savedRoutine({ examDate: "2026-11-25" }, []);
    const routine = savedRoutine({}, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
    ]);
    const result = await actions.updateExamRoutine(routine.id, {
      ...NEW,
      examDate: "2026-11-25",
    });
    expect(result).toMatchObject({
      fieldErrors: { examDate: expect.stringContaining("on 25 Nov 2026") },
    });
    expect(routine.examDate).toEqual(day("2026-11-22"));
    expect(store.papers).toHaveLength(1);
  });

  it("is gone for an unknown id, another session's routine or a bad id", async () => {
    const elsewhere = savedRoutine({ sessionId: 2 }, []);
    for (const id of [999, elsewhere.id, "x", -1]) {
      expect(await actions.updateExamRoutine(id, NEW)).toEqual({
        ok: false,
        error: "This exam routine no longer exists",
        code: "NOT_FOUND",
      });
    }
    expect(store.routines).toEqual([elsewhere]);
  });
});

describe("deleteExamRoutine", () => {
  it("deletes the routine and its papers", async () => {
    const keep = savedRoutine({ examDate: "2026-11-23" }, [
      { subjectId: 3, timeScheduleId: 10, classRoomId: 200 },
    ]);
    const routine = savedRoutine({}, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
      { subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
    ]);
    expect(await actions.deleteExamRoutine(routine.id)).toEqual({ ok: true });
    expect(store.routines).toEqual([keep]);
    expect(store.papers.map((p) => p.examRoutineId)).toEqual([keep.id]);
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/exam-routine");
  });

  it("leaves another session's routine alone", async () => {
    const elsewhere = savedRoutine({ sessionId: 2 }, [
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
    ]);
    expect(await actions.deleteExamRoutine(elsewhere.id)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(store.routines).toHaveLength(1);
    expect(store.papers).toHaveLength(1);
  });
});

describe("getExamSheet", () => {
  it("returns every date's papers of the exam, by date then time", async () => {
    savedRoutine({ examDate: "2026-11-24" }, [
      { subjectId: 3, timeScheduleId: 10, classRoomId: 200 },
    ]);
    savedRoutine({}, [
      { subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
      { subjectId: 1, timeScheduleId: 10, classRoomId: 200 },
    ]);
    // Another exam type and another section: not this exam.
    savedRoutine({ examTypeId: 8 }, [
      { subjectId: 3, timeScheduleId: 12, classRoomId: 200 },
    ]);
    savedRoutine({ sectionId: 2 }, [
      { subjectId: 3, timeScheduleId: 12, classRoomId: 201 },
    ]);
    const result = await actions.getExamSheet({
      classId: "1",
      sectionId: "1",
      examTypeId: "7",
    });
    expect(result).toEqual({
      ok: true,
      data: {
        className: "ZZ Test Class 1",
        sectionName: "ZZ A",
        examTypeName: "ZZ Test Exam",
        papers: [
          {
            examDate: "2026-11-22",
            timeScheduleId: 10,
            startTime: "10:00",
            endTime: "10:59",
            subjectName: "ZZ Sub 1",
            roomNo: "ZZ-R1",
          },
          {
            examDate: "2026-11-22",
            timeScheduleId: 11,
            startTime: "11:00",
            endTime: "11:59",
            subjectName: "ZZ Sub 2",
            roomNo: "ZZ-R2",
          },
          {
            examDate: "2026-11-24",
            timeScheduleId: 10,
            startTime: "10:00",
            endTime: "10:59",
            subjectName: "ZZ Sub 3",
            roomNo: "ZZ-R1",
          },
        ],
      },
    });
  });

  it("is gone when the exam has no routine, and refuses a bad key", async () => {
    expect(
      await actions.getExamSheet({ classId: 1, sectionId: 1, examTypeId: 7 }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await actions.getExamSheet({ classId: "x" })).toEqual({
      ok: false,
      error: "We couldn't load the exam routine. Please try again.",
    });
  });
});

describe("studentExamSheet (S-05)", () => {
  it("reads only the student's own class-section, from their enrollment", async () => {
    store.enrollments = [
      { userId: "u-zz", sessionId: 1, classId: 1, sectionId: 1 },
    ];
    savedRoutine({}, [{ subjectId: 1, timeScheduleId: 10, classRoomId: 200 }]);
    savedRoutine({ sectionId: 2 }, [
      { subjectId: 2, timeScheduleId: 11, classRoomId: 201 },
    ]);
    const sheet = await queries.studentExamSheet("u-zz", 1, 7);
    expect(sheet?.sectionName).toBe("ZZ A");
    expect(sheet?.papers.map((p) => p.subjectName)).toEqual(["ZZ Sub 1"]);
  });

  it("is null without an enrollment, or without a routine of that type", async () => {
    savedRoutine({}, [{ subjectId: 1, timeScheduleId: 10, classRoomId: 200 }]);
    expect(await queries.studentExamSheet("u-none", 1, 7)).toBeNull();
    store.enrollments = [
      { userId: "u-zz", sessionId: 1, classId: 1, sectionId: 1 },
    ];
    expect(await queries.studentExamSheet("u-zz", 1, 8)).toBeNull();
    // Another session's enrollment doesn't count.
    expect(await queries.studentExamSheet("u-zz", 2, 7)).toBeNull();
  });
});

describe("who may change the routine (OQ-3)", () => {
  it("is admins and teachers, for every action", async () => {
    const routine = savedRoutine({}, []);
    await actions.createExamRoutine(NEW);
    await actions.updateExamRoutine(routine.id, NEW);
    await actions.deleteExamRoutine(routine.id);
    await actions.getExamSheet({ classId: 1, sectionId: 1, examTypeId: 7 });
    expect(vi.mocked(requireRole).mock.calls).toEqual(
      Array.from({ length: 4 }, () => ["admin", "teacher"]),
    );
  });

  it("lets a teacher edit (every class until OQ-2)", async () => {
    vi.mocked(requireRole).mockResolvedValue({
      user: { id: "t-1", role: "teacher" },
    } as Awaited<ReturnType<typeof requireRole>>);
    expect((await actions.createExamRoutine(NEW)).ok).toBe(true);
    expect((await actions.updateExamRoutine(1, NEW)).ok).toBe(true);
    expect((await actions.deleteExamRoutine(1)).ok).toBe(true);
    vi.mocked(requireRole).mockReset();
    vi.mocked(requireRole).mockResolvedValue({
      user: { id: "u-admin", role: "admin" },
    } as Awaited<ReturnType<typeof requireRole>>);
  });
});
