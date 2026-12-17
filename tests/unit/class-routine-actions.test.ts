// A-14/A-15, T-04/T-05 Class Routine actions against an in-memory stand-in
// for the database: the teacher comes from Subject Assign (OQ-18), an empty
// room is the first free one, the three clashes are found by query (BR-R2)
// and, when a write races past the check, by the unique indexes (P2002);
// the Add page saves all or nothing; the session is the working one and
// the role is admin or teacher (OQ-3).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
  teacherRoutineScope: vi.fn(() => ({})),
}));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({ id: 1, name: "2026" })),
}));

type Day = "SAT" | "SUN" | "MON" | "TUE" | "WED" | "THU" | "FRI";
type Status = "ACTIVE" | "INACTIVE";
type Period = {
  id: number;
  sessionId: number;
  classId: number;
  sectionId: number;
  shiftId: number | null;
  day: Day;
  timeScheduleId: number;
  subjectId: number;
  teacherId: string;
  classRoomId: number;
};
type NewPeriod = Omit<Period, "id">;

const NAMES = vi.hoisted(() => ({
  classes: { 1: "ZZ Test Class 1", 3: "Four" } as Record<number, string>,
  sections: { 1: "ZZ A", 2: "ZZ B", 3: "A" } as Record<number, string>,
  subjects: { 1: "ZZ Sub 1", 2: "ZZ Sub 2", 9: "ZZ Sub 9" } as Record<
    number,
    string
  >,
  teachers: {
    "t-1": "ZZ Teacher One",
    "t-2": "ZZ Teacher Two",
    "t-9": "ZZ Teacher Nine",
  } as Record<string, string>,
}));

const store = vi.hoisted(() => ({
  periods: [] as Period[],
  nextId: 1,
  /** Class Setup links of class 1. */
  linked: [1, 2],
  assigns: {} as Record<
    string,
    { status: Status; items: { subjectId: number; teacherId: string }[] }
  >,
  subjectStatus: {} as Record<number, Status>,
  staffStatus: {} as Record<string, Status>,
  rooms: [] as { id: number; roomNo: string; status: Status }[],
  slots: [] as {
    id: number;
    type: "CLASS" | "EXAM";
    status: Status;
    startTime: string;
    endTime: string;
  }[],
  /** Another user's write landing between the check and this write. */
  beforeWrite: null as null | (() => void),
  /** ...and gone again before the action looks a second time. */
  afterRefusal: null as null | (() => void),
  /** Rows those other users wrote: committed, whatever this transaction does. */
  external: new Set<number>(),
}));

const db = vi.hoisted(() => {
  const UNIQUE: [string, (p: NewPeriod) => string][] = [
    [
      "uq_routine_class_slot",
      (p) =>
        `${p.sessionId}|${p.classId}|${p.sectionId}|${p.day}|${p.timeScheduleId}`,
    ],
    [
      "uq_routine_teacher_slot",
      (p) => `${p.sessionId}|${p.day}|${p.timeScheduleId}|${p.teacherId}`,
    ],
    [
      "uq_routine_room_slot",
      (p) => `${p.sessionId}|${p.day}|${p.timeScheduleId}|${p.classRoomId}`,
    ],
  ];
  /** What MariaDB does: refuse the row a unique index already has. */
  async function guard(row: NewPeriod, exceptId?: number) {
    const { Prisma: P } = await import("@/generated/prisma/client");
    for (const [index, key] of UNIQUE) {
      const taken = store.periods.some(
        (p) => p.id !== exceptId && key(p) === key(row),
      );
      if (taken) {
        store.afterRefusal?.();
        throw new P.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "7.10.1",
          meta: {
            modelName: "ClassRoutine",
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
  function beforeWrite() {
    const hook = store.beforeWrite;
    store.beforeWrite = null;
    const first = store.nextId;
    hook?.();
    for (let id = first; id < store.nextId; id++) store.external.add(id);
  }
  const roomNo = (id: number) =>
    store.rooms.find((room) => room.id === id)?.roomNo ?? "?";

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
    shift: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 5 ? { status: "ACTIVE" } : null,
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
            items: assign.items.map((item) => ({
              subjectId: item.subjectId,
              teacherId: item.teacherId,
              subject: {
                name: NAMES.subjects[item.subjectId],
                status: store.subjectStatus[item.subjectId] ?? "ACTIVE",
              },
              teacher: {
                name: NAMES.teachers[item.teacherId],
                staff: store.staffStatus[item.teacherId]
                  ? { status: store.staffStatus[item.teacherId] }
                  : null,
              },
            })),
          };
        },
      ),
    },
    timeSchedule: { findMany: vi.fn(async () => store.slots) },
    classRoom: { findMany: vi.fn(async () => store.rooms) },
    classRoutine: {
      findMany: vi.fn(
        async ({ where }: { where: { sessionId: number; day: Day } }) =>
          store.periods
            .filter(
              (p) => p.sessionId === where.sessionId && p.day === where.day,
            )
            .map((p) => ({
              ...p,
              class: { name: NAMES.classes[p.classId] },
              section: { name: NAMES.sections[p.sectionId] },
              subject: { name: NAMES.subjects[p.subjectId] },
              teacher: { name: NAMES.teachers[p.teacherId] },
              classRoom: { roomNo: roomNo(p.classRoomId) },
            })),
      ),
      findFirst: vi.fn(
        async ({ where }: { where: { id: number; sessionId: number } }) =>
          store.periods.find(
            (p) => p.id === where.id && p.sessionId === where.sessionId,
          ) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: NewPeriod }) => {
        beforeWrite();
        await guard(data);
        const period = { id: store.nextId++, ...data };
        store.periods.push(period);
        return { id: period.id };
      }),
      createMany: vi.fn(async ({ data }: { data: NewPeriod[] }) => {
        beforeWrite();
        const added = new Set<number>();
        try {
          for (const row of data) {
            await guard(row);
            const id = store.nextId++;
            added.add(id);
            store.periods.push({ id, ...row });
          }
        } catch (error) {
          // One statement: none of its rows stay.
          store.periods = store.periods.filter((p) => !added.has(p.id));
          throw error;
        }
        return { count: data.length };
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: number };
          data: Partial<NewPeriod>;
        }) => {
          beforeWrite();
          const period = store.periods.find((p) => p.id === where.id);
          if (!period) throw new Error("not found");
          const next = { ...period, ...data };
          await guard(next, period.id);
          Object.assign(period, data);
          return period;
        },
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: { id: number; sessionId: number } }) => {
          const before = store.periods.length;
          store.periods = store.periods.filter(
            (p) => !(p.id === where.id && p.sessionId === where.sessionId),
          );
          return { count: before - store.periods.length };
        },
      ),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (work: (tx: typeof prisma) => Promise<unknown>) => {
      // All or nothing, as the database's transaction is.
      const saved = store.periods.map((p) => ({ ...p }));
      try {
        return await work(prisma);
      } catch (error) {
        const theirs = store.periods.filter(
          (p) => store.external.has(p.id) && !saved.some((s) => s.id === p.id),
        );
        store.periods = [...saved, ...theirs];
        throw error;
      }
    },
  );
  return prisma;
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const { getWorkingSession } = await import("@/lib/session");
const actions = await import("@/features/routines/class-routine/actions");

const RACE = "This slot was just taken. Refresh and try again.";

/** A period saved by someone else; defaults: ZZ B, Sunday 09:00, ZZ Sub 2, room ZZ-R1. */
function saved(over: Partial<Period> = {}): Period {
  const period: Period = {
    id: store.nextId++,
    sessionId: 1,
    classId: 1,
    sectionId: 2,
    shiftId: null,
    day: "SUN",
    timeScheduleId: 10,
    subjectId: 2,
    teacherId: "t-2",
    classRoomId: 200,
    ...over,
  };
  store.periods.push(period);
  return period;
}

/** The calendar's "+" on ZZ A, Sunday 09:00. */
const NEW = {
  classId: "1",
  sectionId: "1",
  shiftId: "",
  day: "SUN",
  timeScheduleId: "10",
  subjectId: "1",
  classRoomId: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  store.periods = [];
  store.nextId = 1;
  store.linked = [1, 2];
  const both = [
    { subjectId: 1, teacherId: "t-1" },
    { subjectId: 2, teacherId: "t-2" },
  ];
  store.assigns = {
    "1:1": { status: "ACTIVE", items: both },
    "1:2": { status: "ACTIVE", items: both },
    "3:3": { status: "ACTIVE", items: [{ subjectId: 9, teacherId: "t-9" }] },
  };
  store.subjectStatus = {};
  store.staffStatus = { "t-1": "ACTIVE", "t-2": "ACTIVE" };
  store.rooms = [
    { id: 201, roomNo: "ZZ-R2", status: "ACTIVE" },
    { id: 200, roomNo: "ZZ-R1", status: "ACTIVE" },
    { id: 202, roomNo: "ZZ-R0", status: "INACTIVE" },
  ];
  store.slots = [
    {
      id: 10,
      type: "CLASS",
      status: "ACTIVE",
      startTime: "09:00",
      endTime: "09:59",
    },
    {
      id: 20,
      type: "CLASS",
      status: "ACTIVE",
      startTime: "11:00",
      endTime: "11:59",
    },
    {
      id: 40,
      type: "CLASS",
      status: "INACTIVE",
      startTime: "14:00",
      endTime: "14:59",
    },
    {
      id: 50,
      type: "EXAM",
      status: "ACTIVE",
      startTime: "16:00",
      endTime: "17:00",
    },
  ];
  store.beforeWrite = null;
  store.afterRefusal = null;
  store.external = new Set();
});

describe("createPeriod", () => {
  it("takes the Subject Assign teacher, the first free room and the working session", async () => {
    const result = await actions.createPeriod({
      ...NEW,
      // Never trusted from the client.
      sessionId: 99,
      teacherId: "t-9",
    });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(store.periods).toEqual([
      {
        id: 1,
        sessionId: 1,
        classId: 1,
        sectionId: 1,
        shiftId: null,
        day: "SUN",
        timeScheduleId: 10,
        subjectId: 1,
        teacherId: "t-1",
        classRoomId: 200,
      },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(
      "/admin/routines/class-routine",
      "layout",
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      "/teacher/routines/class-routine",
      "layout",
    );
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/class-routine");
  });

  it("keeps a chosen room and a shift label", async () => {
    const result = await actions.createPeriod({
      ...NEW,
      shiftId: "5",
      classRoomId: "201",
    });
    expect(result.ok).toBe(true);
    expect(store.periods[0]).toMatchObject({ shiftId: 5, classRoomId: 201 });
  });

  it("checks the fields before touching the database", async () => {
    const result = await actions.createPeriod({
      ...NEW,
      subjectId: "",
      day: "Sunday",
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { subjectId: "Subject is required", day: "Day is required" },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("needs a working session", async () => {
    vi.mocked(getWorkingSession).mockResolvedValueOnce(null);
    const result = await actions.createPeriod(NEW);
    expect(result.ok).toBe(false);
    expect(store.periods).toEqual([]);
  });

  it("refuses the class-section's own slot (class clash)", async () => {
    saved({ sectionId: 1 });
    const message =
      "ZZ Test Class 1 (ZZ A) already has ZZ Sub 2 on Sunday at 09:00 – 09:59.";
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error: message,
      fieldErrors: { timeScheduleId: message },
    });
    expect(store.periods).toHaveLength(1);
  });

  it("refuses a teacher already teaching then (teacher clash)", async () => {
    saved({ subjectId: 1, teacherId: "t-1" });
    const message =
      "ZZ Teacher One already has a class on Sunday at 09:00 – 09:59 (ZZ Test Class 1 (ZZ B)).";
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error: message,
      fieldErrors: { teacherId: message },
    });
  });

  it("refuses a room already used then (room clash)", async () => {
    saved();
    const message =
      "Room ZZ-R1 is already used on Sunday at 09:00 – 09:59 by ZZ Test Class 1 (ZZ B).";
    expect(await actions.createPeriod({ ...NEW, classRoomId: "200" })).toEqual({
      ok: false,
      error: message,
      fieldErrors: { classRoomId: message },
    });
  });

  it("auto-assigns around busy rooms, and says when none is free", async () => {
    saved();
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: true,
      data: { id: 2 },
    });
    expect(store.periods[1]?.classRoomId).toBe(201);

    store.periods = [];
    saved();
    saved({
      classId: 3,
      sectionId: 3,
      subjectId: 9,
      teacherId: "t-9",
      classRoomId: 201,
    });
    const message =
      "No free room on Sunday at 09:00 – 09:59. Choose a room or free one first.";
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error: message,
      fieldErrors: { classRoomId: message },
    });
  });

  it("refuses an inactive teacher", async () => {
    store.staffStatus["t-1"] = "INACTIVE";
    const message =
      "ZZ Teacher One is inactive. Change the teacher in Subject Assign first.";
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error: message,
      fieldErrors: { teacherId: message },
    });
  });

  it("refuses a subject that isn't in the Subject Assign", async () => {
    const result = await actions.createPeriod({ ...NEW, subjectId: "9" });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        subjectId:
          "This subject is not in the Subject Assign of ZZ Test Class 1 (ZZ A).",
      },
    });
  });

  it("refuses a class-section without a Subject Assign", async () => {
    delete store.assigns["1:1"];
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error:
        "No subjects are assigned to ZZ Test Class 1 (ZZ A). Add them in Subject Assign first.",
    });
  });

  it("refuses a section no longer linked in Class Setup, and an inactive slot", async () => {
    store.linked = [2];
    expect(await actions.createPeriod(NEW)).toMatchObject({
      ok: false,
      fieldErrors: { sectionId: "The selected section is no longer available" },
    });
    store.linked = [1, 2];
    expect(
      await actions.createPeriod({ ...NEW, timeScheduleId: "40" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        timeScheduleId: "The selected time is no longer available",
      },
    });
    expect(
      await actions.createPeriod({ ...NEW, timeScheduleId: "50" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        timeScheduleId: "The selected time is no longer available",
      },
    });
  });

  it("names a clash that raced past the check (the unique index refused it)", async () => {
    store.beforeWrite = () => {
      saved({ subjectId: 1, teacherId: "t-1", classRoomId: 201 });
    };
    expect(await actions.createPeriod(NEW)).toMatchObject({
      ok: false,
      error:
        "ZZ Teacher One already has a class on Sunday at 09:00 – 09:59 (ZZ Test Class 1 (ZZ B)).",
    });
    expect(store.periods).toHaveLength(1);
  });

  it("says the slot was just taken when the racing period is gone again", async () => {
    store.beforeWrite = () => {
      saved({ sectionId: 1 });
    };
    store.afterRefusal = () => {
      store.periods = [];
    };
    expect(await actions.createPeriod(NEW)).toEqual({
      ok: false,
      error: RACE,
      fieldErrors: { timeScheduleId: RACE },
    });
  });
});

describe("updatePeriod", () => {
  it("changes the subject, and the teacher with it; keeps the room", async () => {
    const period = saved({ sectionId: 1, subjectId: 1, teacherId: "t-1" });
    const result = await actions.updatePeriod(period.id, {
      subjectId: "2",
      classRoomId: "200",
    });
    expect(result).toEqual({ ok: true, data: { id: period.id } });
    expect(store.periods[0]).toMatchObject({
      subjectId: 2,
      teacherId: "t-2",
      classRoomId: 200,
    });
  });

  it("keeps a room that became inactive; refuses one that was inactive already", async () => {
    const period = saved({ sectionId: 1, classRoomId: 202 });
    expect(
      (
        await actions.updatePeriod(period.id, {
          subjectId: "1",
          classRoomId: "202",
        })
      ).ok,
    ).toBe(true);
    const other = saved({ sectionId: 1, timeScheduleId: 20 });
    expect(
      await actions.updatePeriod(other.id, {
        subjectId: "2",
        classRoomId: "202",
      }),
    ).toMatchObject({
      ok: false,
      fieldErrors: { classRoomId: "The selected room is no longer available" },
    });
  });

  it("refuses the new teacher's clash", async () => {
    const period = saved({ sectionId: 1 });
    saved({
      classId: 3,
      sectionId: 3,
      subjectId: 9,
      teacherId: "t-1",
      classRoomId: 201,
    });
    const result = await actions.updatePeriod(period.id, {
      subjectId: "1",
      classRoomId: "200",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: {
        teacherId:
          "ZZ Teacher One already has a class on Sunday at 09:00 – 09:59 (Four (A)).",
      },
    });
    expect(store.periods[0]).toMatchObject({ subjectId: 2, teacherId: "t-2" });
  });

  it("says a period deleted meanwhile, or of another session, no longer exists", async () => {
    saved({ sessionId: 2 });
    for (const id of [1, 77]) {
      expect(
        await actions.updatePeriod(id, { subjectId: "1", classRoomId: "" }),
      ).toEqual({
        ok: false,
        error: "This period no longer exists",
        code: "NOT_FOUND",
      });
    }
  });
});

describe("movePeriod", () => {
  it("moves to another day and slot, keeping its room", async () => {
    const period = saved({ sectionId: 1 });
    const result = await actions.movePeriod(period.id, {
      day: "MON",
      timeScheduleId: "20",
    });
    expect(result).toEqual({ ok: true, data: { id: period.id } });
    expect(store.periods[0]).toMatchObject({
      day: "MON",
      timeScheduleId: 20,
      classRoomId: 200,
    });
  });

  it("refuses an occupied cell: no swap", async () => {
    const period = saved({ sectionId: 1 });
    saved({
      sectionId: 1,
      subjectId: 1,
      teacherId: "t-1",
      timeScheduleId: 20,
      classRoomId: 201,
    });
    const result = await actions.movePeriod(period.id, {
      day: "SUN",
      timeScheduleId: "20",
    });
    expect(result).toMatchObject({
      ok: false,
      error:
        "ZZ Test Class 1 (ZZ A) already has ZZ Sub 1 on Sunday at 11:00 – 11:59.",
    });
    expect(store.periods[0]).toMatchObject({ day: "SUN", timeScheduleId: 10 });
  });

  it("refuses a target where its room is taken", async () => {
    const period = saved({ sectionId: 1, subjectId: 1, teacherId: "t-1" });
    saved({
      classId: 3,
      sectionId: 3,
      subjectId: 9,
      teacherId: "t-9",
      day: "TUE",
    });
    const result = await actions.movePeriod(period.id, {
      day: "TUE",
      timeScheduleId: "10",
    });
    expect(result).toMatchObject({
      ok: false,
      error:
        "Room ZZ-R1 is already used on Tuesday at 09:00 – 09:59 by Four (A).",
    });
  });

  it("refuses a target that isn't an active Class slot", async () => {
    const period = saved({ sectionId: 1 });
    expect(
      await actions.movePeriod(period.id, { day: "SUN", timeScheduleId: "40" }),
    ).toMatchObject({
      ok: false,
      error: "The selected time is no longer available",
    });
    expect(
      await actions.movePeriod(period.id, {
        day: "Funday",
        timeScheduleId: "20",
      }),
    ).toEqual({
      ok: false,
      error: "Day is required",
    });
  });
});

describe("deletePeriod", () => {
  it("deletes a period of the working session only", async () => {
    const mine = saved();
    const other = saved({ sessionId: 2 });
    expect(await actions.deletePeriod(other.id)).toMatchObject({
      ok: false,
      error: "This period no longer exists",
    });
    expect(await actions.deletePeriod(mine.id)).toEqual({ ok: true });
    expect(store.periods.map((p) => p.id)).toEqual([other.id]);
  });
});

describe("createDayPeriods (the Add page)", () => {
  const DAY = { classId: "1", sectionId: "1", shiftId: "", day: "WED" };

  it("saves every row in one go", async () => {
    const result = await actions.createDayPeriods({
      ...DAY,
      rows: [
        { subjectId: "1", timeScheduleId: "10", classRoomId: "" },
        { subjectId: "2", timeScheduleId: "20", classRoomId: "201" },
      ],
    });
    expect(result).toEqual({ ok: true, data: { count: 2 } });
    expect(
      store.periods.map((p) => [
        p.day,
        p.timeScheduleId,
        p.teacherId,
        p.classRoomId,
      ]),
    ).toEqual([
      ["WED", 10, "t-1", 200],
      ["WED", 20, "t-2", 201],
    ]);
  });

  it("saves nothing when a row clashes, and puts the message under that row", async () => {
    saved({ day: "WED", timeScheduleId: 20, subjectId: 2, teacherId: "t-2" });
    const result = await actions.createDayPeriods({
      ...DAY,
      rows: [
        { subjectId: "1", timeScheduleId: "10", classRoomId: "" },
        { subjectId: "2", timeScheduleId: "20", classRoomId: "" },
      ],
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        "rows.1.teacherId":
          "ZZ Teacher Two already has a class on Wednesday at 11:00 – 11:59 (ZZ Test Class 1 (ZZ B)).",
      },
    });
    expect(store.periods).toHaveLength(1);
  });

  it("uses each time once and needs one row, before the database", async () => {
    const row = { subjectId: "1", timeScheduleId: "10", classRoomId: "" };
    expect(
      await actions.createDayPeriods({
        ...DAY,
        rows: [row, { ...row, subjectId: "2" }],
      }),
    ).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { "rows.1.timeScheduleId": "Each time can be used once" },
    });
    expect(await actions.createDayPeriods({ ...DAY, rows: [] })).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { rows: "Add at least one period" },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a class-section without a Subject Assign as a whole", async () => {
    store.assigns["1:1"] = { status: "INACTIVE", items: [] };
    expect(
      await actions.createDayPeriods({
        ...DAY,
        rows: [{ subjectId: "1", timeScheduleId: "10", classRoomId: "" }],
      }),
    ).toEqual({
      ok: false,
      error:
        "No subjects are assigned to ZZ Test Class 1 (ZZ A). Add them in Subject Assign first.",
    });
  });

  it("rolls back every row when the unique index refuses one (a race)", async () => {
    store.beforeWrite = () => {
      saved({
        day: "WED",
        timeScheduleId: 20,
        subjectId: 1,
        teacherId: "t-1",
        classRoomId: 201,
      });
    };
    store.afterRefusal = () => {
      store.periods = store.periods.filter(
        (p) => p.day !== "WED" || p.sectionId !== 2,
      );
    };
    const result = await actions.createDayPeriods({
      ...DAY,
      rows: [
        { subjectId: "2", timeScheduleId: "10", classRoomId: "" },
        { subjectId: "1", timeScheduleId: "20", classRoomId: "" },
      ],
    });
    expect(result).toEqual({ ok: false, error: RACE });
    expect(store.periods).toEqual([]);
  });
});

describe("who may change the routine (OQ-3)", () => {
  it("is admins and teachers, for every action", async () => {
    const period = saved({ sectionId: 1 });
    await actions.createPeriod(NEW);
    await actions.updatePeriod(period.id, { subjectId: "2", classRoomId: "" });
    await actions.movePeriod(period.id, { day: "MON", timeScheduleId: "10" });
    await actions.deletePeriod(period.id);
    await actions.createDayPeriods({
      classId: "1",
      sectionId: "1",
      day: "SAT",
      rows: [],
    });
    expect(vi.mocked(requireRole).mock.calls).toEqual(
      Array.from({ length: 5 }, () => ["admin", "teacher"]),
    );
  });

  it("lets a teacher edit (every class until OQ-2)", async () => {
    vi.mocked(requireRole).mockResolvedValueOnce({
      user: { id: "t-1", role: "teacher" },
    } as Awaited<ReturnType<typeof requireRole>>);
    const period = saved({ sectionId: 1 });
    expect(
      (
        await actions.updatePeriod(period.id, {
          subjectId: "1",
          classRoomId: "",
        })
      ).ok,
    ).toBe(true);
  });

  it("stops anyone else before the database (requireRole redirects)", async () => {
    vi.mocked(requireRole).mockRejectedValue(new Error("NEXT_REDIRECT"));
    const calls = [
      () => actions.createPeriod(NEW),
      () => actions.updatePeriod(1, { subjectId: "1", classRoomId: "" }),
      () => actions.movePeriod(1, { day: "MON", timeScheduleId: "10" }),
      () => actions.deletePeriod(1),
      () => actions.createDayPeriods({ ...NEW, rows: [] }),
    ];
    for (const call of calls)
      await expect(call()).rejects.toThrow("NEXT_REDIRECT");
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.classRoutine.deleteMany).not.toHaveBeenCalled();
    vi.mocked(requireRole).mockReset();
  });
});
