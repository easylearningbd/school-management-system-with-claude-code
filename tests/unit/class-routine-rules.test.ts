// Class Routine rules (PRD §7.4 BR-R1-BR-R3, BR-G6; OQ-3, OQ-18, decided
// Dec 2026): the Saturday week, the labels, the shift rule, the free room,
// the clashes and their messages, the unique indexes, and the checks of a
// period. Pure: no database.
import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { todayAtSchool } from "@/lib/format";
import {
  addWeeks,
  CLASS_ROUTINE_MESSAGES as M,
  clashKindOfIndex,
  clashMessage,
  classSectionName,
  dayDateLabel,
  daysOfWeek,
  findClash,
  firstFreeRoom,
  groupProblem,
  periodsLeftBehind,
  planOnePeriod,
  planPeriod,
  raceProblem,
  routinePdfName,
  shownForShift,
  slotLabel,
  slotLabel12,
  slotText,
  teacherMoveClash,
  teacherMoves,
  weekFromParam,
  weekRangeLabel,
  weekStartOf,
  type AssignedPeriod,
  type DayPeriod,
  type PeriodGroup,
  type RoutineFacts,
  type TeacherPeriod,
} from "@/features/routines/class-routine/rules";
import {
  dayPeriodsSchema,
  periodChangeSchema,
  periodSchema,
  routineFieldErrors,
} from "@/features/routines/class-routine/schemas";

// crud.ts (uniqueIndexOf) is server-only.
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { uniqueIndexOf } = await import("@/lib/crud");

describe("the Saturday week (BR-G6)", () => {
  // 12 Dec 2026 is a Saturday.
  it.each([
    ["2026-12-12", "Saturday"],
    ["2026-12-13", "Sunday"],
    ["2026-12-14", "Monday"],
    ["2026-12-15", "Tuesday"],
    ["2026-12-16", "Wednesday"],
    ["2026-12-17", "Thursday"],
    ["2026-12-18", "Friday"],
  ])("%s (%s) is in the week of Saturday 12 Dec", (date) => {
    expect(weekStartOf(date)).toBe("2026-12-12");
  });

  it("starts a new week on Saturday", () => {
    expect(weekStartOf("2026-12-19")).toBe("2026-12-19");
  });

  it("crosses the year: 1 Jan 2027 is in the week of Saturday 26 Dec 2026", () => {
    expect(weekStartOf("2026-12-31")).toBe("2026-12-26");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-26");
    expect(weekStartOf("2027-01-02")).toBe("2027-01-02");
    expect(weekRangeLabel("2026-12-26")).toBe("Dec 26 2026 – Jan 01 2027");
  });

  it("crosses a leap day", () => {
    expect(weekStartOf("2028-03-01")).toBe("2028-02-26");
    expect(daysOfWeek("2028-02-26").map((d) => d.date)).toContain("2028-02-29");
  });

  it("takes today at the school, not in UTC", () => {
    // 20:00 UTC on Friday 18 Dec is 02:00 on Saturday 19 Dec in Dhaka.
    const today = todayAtSchool(new Date("2026-12-18T20:00:00Z"));
    expect(today).toBe("2026-12-19");
    expect(weekFromParam(undefined, today)).toBe("2026-12-19");
    // 17:00 UTC is still Friday in Dhaka (23:00).
    const friday = todayAtSchool(new Date("2026-12-18T17:00:00Z"));
    expect(weekFromParam(undefined, friday)).toBe("2026-12-12");
  });

  it("reads ?week=: any date is its Saturday; anything else is this week", () => {
    const today = "2026-12-17";
    expect(weekFromParam("2026-12-25", today)).toBe("2026-12-19");
    for (const bad of ["", "2026-02-30", "2026-13-01", "12/12/2026", "x", 7]) {
      expect(weekFromParam(bad, today)).toBe("2026-12-12");
    }
    expect(weekFromParam(["2026-12-25"], today)).toBe("2026-12-12");
  });

  it("steps a week back and forward", () => {
    expect(addWeeks("2026-12-12", -1)).toBe("2026-12-05");
    expect(addWeeks("2026-12-12", 1)).toBe("2026-12-19");
  });

  it("lists the seven days, Saturday first, with their dates and labels", () => {
    const days = daysOfWeek("2026-12-12");
    expect(days.map((d) => d.day)).toEqual([
      "SAT",
      "SUN",
      "MON",
      "TUE",
      "WED",
      "THU",
      "FRI",
    ]);
    expect(days.map((d) => dayDateLabel(d.date))).toEqual([
      "Dec 12",
      "Dec 13",
      "Dec 14",
      "Dec 15",
      "Dec 16",
      "Dec 17",
      "Dec 18",
    ]);
    expect(dayDateLabel("2026-12-05")).toBe("Dec 05");
    expect(weekRangeLabel("2026-12-12")).toBe("Dec 12 2026 – Dec 18 2026");
  });
});

describe("labels", () => {
  const slot = { startTime: "09:00", endTime: "09:59" };
  it("names a slot in the calendar, in sentences and on the printout", () => {
    expect(slotLabel(slot)).toBe("09:00 - 09:59");
    expect(slotText(slot)).toBe("09:00 – 09:59");
    expect(slotLabel12(slot)).toBe("9:00 AM - 9:59 AM");
    expect(slotLabel12({ startTime: "12:00", endTime: "13:30" })).toBe(
      "12:00 PM - 1:30 PM",
    );
  });

  it("names a class-section", () => {
    expect(classSectionName("Three", "B")).toBe("Three (B)");
  });
});

describe("routinePdfName (S-03 Pdf Download)", () => {
  it("names the file after the class and section", () => {
    expect(routinePdfName("Three", "B")).toBe("class-routine-three-b.pdf");
    expect(routinePdfName("ZZ Test Class 1", "ZZ A")).toBe(
      "class-routine-zz-test-class-1-zz-a.pdf",
    );
    expect(routinePdfName("Café (Day)", "Ä/1")).toBe(
      "class-routine-cafe-day-a-1.pdf",
    );
    expect(routinePdfName("..", "শাখা")).toBe("class-routine-x-x.pdf");
  });
});

describe("the shift rule (decided Dec 2026)", () => {
  it("shows every period when no shift is chosen", () => {
    expect(shownForShift(null, null)).toBe(true);
    expect(shownForShift(4, null)).toBe(true);
  });

  it("shows the shift's periods and those without a shift", () => {
    expect(shownForShift(4, 4)).toBe(true);
    expect(shownForShift(null, 4)).toBe(true);
    expect(shownForShift(5, 4)).toBe(false);
  });
});

describe("the first free room", () => {
  const rooms = [
    { id: 1, roomNo: "101", status: "ACTIVE" as const },
    { id: 2, roomNo: "10", status: "ACTIVE" as const },
    { id: 3, roomNo: "2", status: "INACTIVE" as const },
    { id: 4, roomNo: "B-1", status: "ACTIVE" as const },
    { id: 5, roomNo: "a-9", status: "ACTIVE" as const },
  ];

  it("goes by Room No as people read it, active rooms only", () => {
    expect(firstFreeRoom(rooms, new Set())?.roomNo).toBe("10");
    expect(firstFreeRoom(rooms, new Set([2]))?.roomNo).toBe("101");
    expect(firstFreeRoom(rooms, new Set([2, 1]))?.roomNo).toBe("a-9");
    expect(firstFreeRoom(rooms, new Set([2, 1, 5]))?.roomNo).toBe("B-1");
  });

  it("is null when every active room is busy", () => {
    expect(firstFreeRoom(rooms, new Set([1, 2, 4, 5]))).toBeNull();
    expect(firstFreeRoom([], new Set())).toBeNull();
  });
});

// Saved periods of Sunday in the session.
const period = (over: Partial<DayPeriod>): DayPeriod => ({
  id: 1,
  classId: 4,
  sectionId: 1,
  timeScheduleId: 30,
  teacherId: "t-samuel",
  classRoomId: 101,
  className: "Four",
  sectionName: "A",
  subjectName: "Chemistry",
  teacherName: "Samuel Turner",
  roomNo: "101",
  ...over,
});
const NOON = { startTime: "12:00", endTime: "12:59" };

describe("clashes (BR-R2) and their messages", () => {
  const sunday = [
    period({ id: 1 }),
    period({
      id: 2,
      classId: 3,
      sectionId: 2,
      className: "Three",
      sectionName: "B",
      subjectName: "Physics",
      timeScheduleId: 20,
      teacherId: "t-natalie",
      teacherName: "Natalie Price",
      classRoomId: 102,
      roomNo: "102",
    }),
  ];

  it("names the class-section's period first", () => {
    const clash = findClash(
      {
        classId: 3,
        sectionId: 2,
        timeScheduleId: 20,
        teacherId: "t-other",
        classRoomId: null,
      },
      sunday,
    );
    expect(clash?.kind).toBe("class");
    expect(
      clashMessage(clash!, "SUN", { startTime: "11:00", endTime: "11:59" }),
    ).toBe("Three (B) already has Physics on Sunday at 11:00 – 11:59.");
  });

  it("then the teacher", () => {
    const clash = findClash(
      {
        classId: 3,
        sectionId: 2,
        timeScheduleId: 30,
        teacherId: "t-samuel",
        classRoomId: 104,
      },
      sunday,
    );
    expect(clash?.kind).toBe("teacher");
    expect(clashMessage(clash!, "SUN", NOON)).toBe(
      "Samuel Turner already has a class on Sunday at 12:00 – 12:59 (Four (A)).",
    );
  });

  it("then the room", () => {
    const clash = findClash(
      {
        classId: 3,
        sectionId: 2,
        timeScheduleId: 30,
        teacherId: "t-other",
        classRoomId: 101,
      },
      sunday,
    );
    expect(clash?.kind).toBe("room");
    expect(clashMessage(clash!, "SUN", NOON)).toBe(
      "Room 101 is already used on Sunday at 12:00 – 12:59 by Four (A).",
    );
  });

  it("finds none in a free slot, with auto-assign, or against the period itself", () => {
    const wanted = {
      classId: 3,
      sectionId: 2,
      timeScheduleId: 30,
      teacherId: "t-other",
      classRoomId: null,
    };
    expect(findClash(wanted, sunday)).toBeNull();
    expect(
      findClash({ ...wanted, classId: 4, sectionId: 1 }, sunday, 1),
    ).toBeNull();
  });

  it("maps each unique index to its clash", () => {
    expect(clashKindOfIndex("uq_routine_class_slot")).toBe("class");
    expect(clashKindOfIndex("uq_routine_teacher_slot")).toBe("teacher");
    expect(clashKindOfIndex("uq_routine_room_slot")).toBe("room");
    expect(clashKindOfIndex("PRIMARY")).toBeNull();
    expect(clashKindOfIndex(null)).toBeNull();
  });

  it("tells a race on an index under that clash's field", () => {
    const race = "This slot was just taken. Refresh and try again.";
    expect(raceProblem("uq_routine_class_slot")).toEqual({
      field: "timeScheduleId",
      message: race,
    });
    expect(raceProblem("uq_routine_teacher_slot").field).toBe("teacherId");
    expect(raceProblem("uq_routine_room_slot").field).toBe("classRoomId");
    expect(raceProblem(null)).toEqual({ field: null, message: race });
  });
});

describe("uniqueIndexOf: the index a P2002 names", () => {
  // The shape Prisma 7.10.1 gives with the MariaDB adapter (seen on the
  // test database).
  const p2002 = (meta: Record<string, unknown>) =>
    new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.10.1",
      meta,
    });

  it("reads the driver adapter's constraint", () => {
    const error = p2002({
      modelName: "ClassRoutine",
      driverAdapterError: {
        name: "DriverAdapterError",
        cause: {
          originalCode: "1062",
          kind: "UniqueConstraintViolation",
          constraint: { index: "uq_routine_teacher_slot" },
        },
      },
    });
    expect(uniqueIndexOf(error)).toBe("uq_routine_teacher_slot");
  });

  it("reads meta.target, and is null for anything else", () => {
    expect(uniqueIndexOf(p2002({ target: "uq_routine_room_slot" }))).toBe(
      "uq_routine_room_slot",
    );
    expect(uniqueIndexOf(p2002({}))).toBeNull();
    expect(uniqueIndexOf(new Error("P2002"))).toBeNull();
    expect(
      uniqueIndexOf(
        new Prisma.PrismaClientKnownRequestError("missing", {
          code: "P2025",
          clientVersion: "7.10.1",
        }),
      ),
    ).toBeNull();
  });
});

// ZZ Test Class 1 (ZZ A) on Sunday: three slots, two subjects, three rooms.
const SLOTS = [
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
    id: 30,
    type: "CLASS",
    status: "ACTIVE",
    startTime: "12:00",
    endTime: "12:59",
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
] as const;
const facts = (over: Partial<RoutineFacts> = {}): RoutineFacts => ({
  className: "ZZ Test Class 1",
  sectionName: "ZZ A",
  classOpen: true,
  sectionOpen: true,
  shiftStatus: "ACTIVE",
  assign: {
    status: "ACTIVE",
    items: [
      {
        subjectId: 1,
        subjectName: "ZZ Sub 1",
        subjectStatus: "ACTIVE",
        teacherId: "t-1",
        teacherName: "ZZ Teacher One",
        staffStatus: "ACTIVE",
      },
      {
        subjectId: 2,
        subjectName: "ZZ Sub 2",
        subjectStatus: "INACTIVE",
        teacherId: "t-2",
        teacherName: "ZZ Teacher Two",
        staffStatus: null,
      },
    ],
  },
  slots: SLOTS.map((slot) => ({ ...slot })),
  rooms: [
    { id: 201, roomNo: "ZZ-R2", status: "ACTIVE" },
    { id: 200, roomNo: "ZZ-R1", status: "ACTIVE" },
    { id: 202, roomNo: "ZZ-R0", status: "INACTIVE" },
  ],
  dayPeriods: [],
  ...over,
});
const GROUP: PeriodGroup = {
  classId: 1,
  sectionId: 1,
  shiftId: null,
  day: "SUN",
};
const ROW = { timeScheduleId: 10, subjectId: 1, classRoomId: null };

describe("checking a period", () => {
  it("gets the Subject Assign teacher and the first free room", () => {
    expect(planOnePeriod(GROUP, ROW, facts())).toEqual({
      ok: true,
      plan: { teacherId: "t-1", classRoomId: 200 },
    });
  });

  it("keeps a chosen room", () => {
    const planned = planOnePeriod(GROUP, { ...ROW, classRoomId: 201 }, facts());
    expect(planned).toEqual({
      ok: true,
      plan: { teacherId: "t-1", classRoomId: 201 },
    });
  });

  it("refuses a class or section no longer open in Class Setup (BR-A1)", () => {
    expect(groupProblem(GROUP, facts({ classOpen: false }))).toEqual({
      field: "classId",
      message: "The selected class is no longer available",
    });
    expect(groupProblem(GROUP, facts({ className: null }))?.field).toBe(
      "classId",
    );
    expect(groupProblem(GROUP, facts({ sectionOpen: false }))).toEqual({
      field: "sectionId",
      message: "The selected section is no longer available",
    });
  });

  it("refuses an inactive shift unless the period already has it", () => {
    const shifted = { ...GROUP, shiftId: 7 };
    expect(groupProblem(shifted, facts({ shiftStatus: "INACTIVE" }))).toEqual({
      field: "shiftId",
      message: "The selected shift is no longer available",
    });
    expect(groupProblem(shifted, facts({ shiftStatus: null }))?.field).toBe(
      "shiftId",
    );
    const saved = {
      id: 9,
      shiftId: 7,
      timeScheduleId: 10,
      subjectId: 1,
      classRoomId: 200,
    };
    expect(
      groupProblem(shifted, facts({ shiftStatus: "INACTIVE" }), saved),
    ).toBeNull();
  });

  it("refuses a class-section without an active Subject Assign (BR-R3)", () => {
    const message =
      "No subjects are assigned to ZZ Test Class 1 (ZZ A). Add them in Subject Assign first.";
    for (const assign of [
      null,
      { status: "INACTIVE" as const, items: facts().assign?.items ?? [] },
      { status: "ACTIVE" as const, items: [] },
    ]) {
      expect(groupProblem(GROUP, facts({ assign }))).toEqual({
        field: null,
        message,
      });
    }
  });

  it("refuses a subject that isn't in the Subject Assign", () => {
    expect(planPeriod(GROUP, { ...ROW, subjectId: 99 }, facts())).toEqual({
      ok: false,
      problem: {
        field: "subjectId",
        message:
          "This subject is not in the Subject Assign of ZZ Test Class 1 (ZZ A).",
      },
    });
  });

  it("refuses an inactive subject, unless the period already has it (BR-G2)", () => {
    const row = { ...ROW, subjectId: 2 };
    expect(planPeriod(GROUP, row, facts())).toEqual({
      ok: false,
      problem: { field: "subjectId", message: M.subjectGone },
    });
    const saved = {
      id: 9,
      shiftId: null,
      timeScheduleId: 10,
      subjectId: 2,
      classRoomId: 200,
    };
    expect(planPeriod(GROUP, row, facts(), saved).ok).toBe(true);
  });

  it("refuses an inactive teacher (BR-P6), even on an edit", () => {
    const inactive = facts();
    const item = inactive.assign?.items[0];
    if (item) item.staffStatus = "INACTIVE";
    const saved = {
      id: 9,
      shiftId: null,
      timeScheduleId: 10,
      subjectId: 1,
      classRoomId: 200,
    };
    for (const keep of [undefined, saved]) {
      expect(planPeriod(GROUP, ROW, inactive, keep)).toEqual({
        ok: false,
        problem: {
          field: "teacherId",
          message:
            "ZZ Teacher One is inactive. Change the teacher in Subject Assign first.",
        },
      });
    }
  });

  it("refuses a slot that isn't an active Class slot; a saved one stays valid", () => {
    const gone = { field: "timeScheduleId", message: M.timeGone };
    expect(planPeriod(GROUP, { ...ROW, timeScheduleId: 99 }, facts())).toEqual({
      ok: false,
      problem: gone,
    });
    expect(planPeriod(GROUP, { ...ROW, timeScheduleId: 50 }, facts())).toEqual({
      ok: false,
      problem: gone,
    });
    expect(planPeriod(GROUP, { ...ROW, timeScheduleId: 40 }, facts())).toEqual({
      ok: false,
      problem: gone,
    });
    const saved = {
      id: 9,
      shiftId: null,
      timeScheduleId: 40,
      subjectId: 1,
      classRoomId: 200,
    };
    expect(
      planPeriod(GROUP, { ...ROW, timeScheduleId: 40 }, facts(), saved).ok,
    ).toBe(true);
  });

  it("refuses an inactive or missing room; the saved one stays valid", () => {
    const gone = { field: "classRoomId", message: M.roomGone };
    expect(planPeriod(GROUP, { ...ROW, classRoomId: 202 }, facts())).toEqual({
      ok: false,
      problem: gone,
    });
    expect(planPeriod(GROUP, { ...ROW, classRoomId: 999 }, facts())).toEqual({
      ok: false,
      problem: gone,
    });
    const saved = {
      id: 9,
      shiftId: null,
      timeScheduleId: 10,
      subjectId: 1,
      classRoomId: 202,
    };
    expect(
      planPeriod(GROUP, { ...ROW, classRoomId: 202 }, facts(), saved).ok,
    ).toBe(true);
  });

  const busy = (over: Partial<DayPeriod>) =>
    period({
      timeScheduleId: 10,
      className: "ZZ Test Class 1",
      sectionName: "ZZ B",
      classId: 1,
      sectionId: 2,
      teacherId: "t-2",
      teacherName: "ZZ Teacher Two",
      subjectName: "ZZ Sub 2",
      classRoomId: 200,
      roomNo: "ZZ-R1",
      ...over,
    });

  it("names each clash under its field", () => {
    const own = busy({ id: 5, sectionId: 1, sectionName: "ZZ A" });
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [own] }))).toEqual({
      ok: false,
      problem: {
        field: "timeScheduleId",
        message:
          "ZZ Test Class 1 (ZZ A) already has ZZ Sub 2 on Sunday at 09:00 – 09:59.",
      },
    });
    const teacher = busy({
      id: 6,
      teacherId: "t-1",
      teacherName: "ZZ Teacher One",
    });
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [teacher] }))).toEqual({
      ok: false,
      problem: {
        field: "teacherId",
        message:
          "ZZ Teacher One already has a class on Sunday at 09:00 – 09:59 (ZZ Test Class 1 (ZZ B)).",
      },
    });
    const room = busy({ id: 7 });
    expect(
      planPeriod(
        GROUP,
        { ...ROW, classRoomId: 200 },
        facts({ dayPeriods: [room] }),
      ),
    ).toEqual({
      ok: false,
      problem: {
        field: "classRoomId",
        message:
          "Room ZZ-R1 is already used on Sunday at 09:00 – 09:59 by ZZ Test Class 1 (ZZ B).",
      },
    });
  });

  it("auto-assigns around the busy rooms, and says so when none is free", () => {
    const r1 = busy({ id: 7 });
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [r1] }))).toEqual({
      ok: true,
      plan: { teacherId: "t-1", classRoomId: 201 },
    });
    const r2 = busy({ id: 8, classId: 9, teacherId: "t-9", classRoomId: 201 });
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [r1, r2] }))).toEqual({
      ok: false,
      problem: {
        field: "classRoomId",
        message:
          "No free room on Sunday at 09:00 – 09:59. Choose a room or free one first.",
      },
    });
    // Another slot's rooms don't count.
    const later = busy({ id: 9, timeScheduleId: 20 });
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [later] })).ok).toBe(
      true,
    );
  });

  it("lets an edited period keep its own slot and room", () => {
    const own = busy({
      id: 5,
      sectionId: 1,
      sectionName: "ZZ A",
      teacherId: "t-1",
    });
    const saved = {
      id: 5,
      shiftId: null,
      timeScheduleId: 10,
      subjectId: 1,
      classRoomId: 200,
    };
    expect(planPeriod(GROUP, ROW, facts({ dayPeriods: [own] }), saved)).toEqual(
      {
        ok: true,
        plan: { teacherId: "t-1", classRoomId: 200 },
      },
    );
  });
});

describe("the schemas", () => {
  it("needs a subject; Room No may be empty (auto-assign)", () => {
    expect(
      periodChangeSchema.safeParse({ subjectId: "", classRoomId: "" }).success,
    ).toBe(false);
    expect(
      periodChangeSchema.parse({ subjectId: "3", classRoomId: "" }),
    ).toEqual({
      subjectId: 3,
      classRoomId: null,
    });
    expect(periodChangeSchema.parse({ subjectId: 3, classRoomId: 9 })).toEqual({
      subjectId: 3,
      classRoomId: 9,
    });
  });

  it("refuses a day outside the week and ids that aren't ids", () => {
    const base = {
      classId: "1",
      sectionId: "2",
      shiftId: "",
      day: "SUN",
      timeScheduleId: "3",
      subjectId: "4",
      classRoomId: "",
    };
    expect(periodSchema.parse(base)).toMatchObject({
      shiftId: null,
      day: "SUN",
    });
    const bad = periodSchema.safeParse({
      ...base,
      day: "SUNDAY",
      classRoomId: "1x",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(routineFieldErrors(bad.error)).toEqual({
        day: "Day is required",
        classRoomId: "The selected room is no longer available",
      });
    }
  });

  const day = (rows: unknown[]) => ({
    classId: "1",
    sectionId: "2",
    shiftId: "",
    day: "SUN",
    rows,
  });

  it("needs at least one period", () => {
    const parsed = dayPeriodsSchema.safeParse(day([]));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(routineFieldErrors(parsed.error)).toEqual({
        rows: "Add at least one period",
      });
    }
  });

  it("uses each time once: the later row gets the message", () => {
    const row = { subjectId: "4", timeScheduleId: "3", classRoomId: "" };
    const parsed = dayPeriodsSchema.safeParse(
      day([row, { ...row, timeScheduleId: "5" }, { ...row, subjectId: "6" }]),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(routineFieldErrors(parsed.error)).toEqual({
        "rows.2.timeScheduleId": "Each time can be used once",
      });
    }
  });

  it("names a repeated time while another row field is still empty", () => {
    const parsed = dayPeriodsSchema.safeParse(
      day([
        { subjectId: "", timeScheduleId: "3", classRoomId: "" },
        { subjectId: "4", timeScheduleId: "3", classRoomId: "" },
        { subjectId: "4", timeScheduleId: "", classRoomId: "" },
      ]),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(routineFieldErrors(parsed.error)).toEqual({
        "rows.0.subjectId": "Subject is required",
        "rows.1.timeScheduleId": "Each time can be used once",
        "rows.2.timeScheduleId": "Time is required",
      });
    }
  });

  it("names each empty row field", () => {
    const parsed = dayPeriodsSchema.safeParse(
      day([{ subjectId: "", timeScheduleId: "", classRoomId: "" }]),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(routineFieldErrors(parsed.error)).toEqual({
        "rows.0.subjectId": "Subject is required",
        "rows.0.timeScheduleId": "Time is required",
      });
    }
  });
});

describe("the Subject Assign guard (BR-R1, BR-R2, OQ-18)", () => {
  const assigned = (
    subjectId: number,
    subjectName: string,
    teacherId: string,
    timeScheduleId = 5,
  ): AssignedPeriod => ({
    day: "SUN",
    timeScheduleId,
    subjectId,
    subjectName,
    teacherId,
  });
  const PERIODS = [
    assigned(12, "Physics", "t1"),
    assigned(13, "Chemistry", "t2", 6),
    assigned(13, "Chemistry", "t2", 7),
  ];

  it("names the first subject, by name, that would leave periods behind", () => {
    expect(periodsLeftBehind(PERIODS, [], "Three (B)")).toBe(
      "Chemistry is in the class routine of Three (B). Remove those periods first.",
    );
    expect(periodsLeftBehind(PERIODS, [13], "Three (B)")).toBe(
      "Physics is in the class routine of Three (B). Remove those periods first.",
    );
  });

  it("lets an edit go that keeps every subject with periods", () => {
    expect(periodsLeftBehind(PERIODS, [12, 13, 14], "Three (B)")).toBeNull();
    expect(periodsLeftBehind([], [], "Three (B)")).toBeNull();
  });

  it("moves the periods of a subject whose teacher changed, once", () => {
    expect(
      teacherMoves(PERIODS, [
        { subjectId: 12, teacherId: "t1" },
        { subjectId: 13, teacherId: "t3" },
        { subjectId: 14, teacherId: "t4" },
      ]),
    ).toEqual([{ subjectId: 13, teacherId: "t3" }]);
  });

  const busy = (
    teacherId: string,
    timeScheduleId: number,
    day: TeacherPeriod["day"] = "SUN",
  ): TeacherPeriod => ({
    id: 90,
    day,
    slot: { startTime: "12:00", endTime: "12:59" },
    classId: 4,
    sectionId: 1,
    timeScheduleId,
    teacherId,
    classRoomId: 2,
    className: "Four",
    sectionName: "A",
    subjectName: "Biology",
    teacherName: "Samuel Turner",
    roomNo: "101",
  });

  it("refuses a new teacher who already has a class at one of the periods", () => {
    const moves = [{ subjectId: 13, teacherId: "t3" }];
    expect(teacherMoveClash(PERIODS, moves, [busy("t3", 7)])).toEqual({
      subjectId: 13,
      message:
        "Samuel Turner already has a class on Sunday at 12:00 – 12:59 (Four (A)).",
    });
  });

  it("lets the move go when the new teacher is free then", () => {
    const moves = [{ subjectId: 13, teacherId: "t3" }];
    // Another teacher, another slot, another day: none is in the way.
    expect(
      teacherMoveClash(PERIODS, moves, [
        busy("t9", 7),
        busy("t3", 5),
        busy("t3", 7, "MON"),
      ]),
    ).toBeNull();
    expect(teacherMoveClash(PERIODS, [], [busy("t3", 7)])).toBeNull();
  });
});
