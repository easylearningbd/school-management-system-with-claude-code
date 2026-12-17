// A-12 Time Schedule: the form's schema, BR-A5 (end after start, no overlap
// within a type) and the actions' clash, in-use (the class routine),
// missing-record and database-error handling, against a mocked table.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as z from "zod";
import { Prisma } from "@/generated/prisma/client";
import {
  compareSlots,
  endsAfterStart,
  minutesOf,
  slotClash,
  slotName,
  slotsOverlap,
  type Slot,
} from "@/features/academic/time-schedules/rules";
import { timeScheduleSchema } from "@/features/academic/time-schedules/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const timeSchedule = {
  findMany: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
};
// The class routine's periods, by the slot they sit in.
const classRoutine = { findMany: vi.fn(), findFirst: vi.fn() };
// The exam routine's papers, by the slot they sit in.
const examRoutinePaper = { findMany: vi.fn(), findFirst: vi.fn() };
vi.mock("@/lib/db", () => ({
  prisma: { timeSchedule, classRoutine, examRoutinePaper },
}));

const { revalidatePath } = await import("next/cache");
const { logActionError } = await import("@/lib/errors");
const { createTimeSchedule, updateTimeSchedule, deleteTimeSchedule } =
  await import("@/features/academic/time-schedules/actions");

const PATH = "/admin/academic/time-schedules";

function issues(result: z.ZodSafeParseResult<unknown>) {
  return result.success
    ? []
    : result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

const GOOD = {
  type: "CLASS",
  status: "ACTIVE",
  startTime: "22:00",
  endTime: "22:30",
};

const slot = (
  id: number,
  type: Slot["type"],
  startTime: string,
  endTime: string,
): Slot => ({ id, type, startTime, endTime });

describe("timeScheduleSchema", () => {
  it("reads the form's values and trims the times", () => {
    const result = timeScheduleSchema.safeParse({
      ...GOOD,
      type: "EXAM",
      status: "INACTIVE",
      startTime: " 10:00 ",
    });
    expect(result.data).toEqual({
      type: "EXAM",
      status: "INACTIVE",
      startTime: "10:00",
      endTime: "22:30",
    });
  });

  it("accepts its own output, as the server parses it again", () => {
    const first = timeScheduleSchema.parse(GOOD);
    expect(timeScheduleSchema.parse(first)).toEqual(first);
  });

  it("names every missing field", () => {
    expect(issues(timeScheduleSchema.safeParse({}))).toEqual([
      { path: "type", message: "Type is required" },
      { path: "status", message: "Status is required" },
      { path: "startTime", message: "Start Time is required" },
      { path: "endTime", message: "End Time is required" },
    ]);
  });

  it("treats empty and blank times as missing, with no comparison message", () => {
    expect(
      issues(
        timeScheduleSchema.safeParse({ ...GOOD, startTime: "", endTime: " " }),
      ),
    ).toEqual([
      { path: "startTime", message: "Start Time is required" },
      { path: "endTime", message: "End Time is required" },
    ]);
    expect(
      issues(timeScheduleSchema.safeParse({ ...GOOD, endTime: "" })),
    ).toEqual([{ path: "endTime", message: "End Time is required" }]);
  });

  it.each(["BREAK", "class", "", 1])("refuses the type %j", (type) => {
    expect(issues(timeScheduleSchema.safeParse({ ...GOOD, type }))).toEqual([
      { path: "type", message: "Type is required" },
    ]);
  });

  it.each(["7:30", "24:00", "22:60", "22:00:00", "10 PM", "abc"])(
    "refuses the time %j",
    (startTime) => {
      expect(
        issues(timeScheduleSchema.safeParse({ ...GOOD, startTime })),
      ).toEqual([
        { path: "startTime", message: "Start Time must be a valid time" },
      ]);
    },
  );

  it.each([
    ["22:00", "22:00"], // ends as it starts
    ["22:30", "22:00"], // ends before it starts
    ["23:00", "00:30"], // would cross midnight
  ])("End Time %s → %s is not later than Start Time", (startTime, endTime) => {
    expect(
      issues(timeScheduleSchema.safeParse({ ...GOOD, startTime, endTime })),
    ).toEqual([
      { path: "endTime", message: "End Time must be later than Start Time" },
    ]);
  });

  it("allows the whole day, one minute apart", () => {
    expect(
      timeScheduleSchema.safeParse({
        ...GOOD,
        startTime: "00:00",
        endTime: "23:59",
      }).success,
    ).toBe(true);
    expect(
      timeScheduleSchema.safeParse({
        ...GOOD,
        startTime: "10:00",
        endTime: "10:01",
      }).success,
    ).toBe(true);
  });
});

describe("BR-A5 time rules", () => {
  it("reads HH:MM as minutes after midnight", () => {
    expect(minutesOf("00:00")).toBe(0);
    expect(minutesOf("13:15")).toBe(795);
    expect(minutesOf("23:59")).toBe(1439);
  });

  it("needs End Time later than Start Time", () => {
    expect(endsAfterStart("13:15", "14:00")).toBe(true);
    expect(endsAfterStart("14:00", "14:00")).toBe(false);
    expect(endsAfterStart("14:00", "13:15")).toBe(false);
  });

  it.each([
    ["22:15", "22:45", true], // across the end
    ["21:45", "22:15", true], // across the start
    ["22:10", "22:20", true], // inside
    ["21:00", "23:00", true], // around
    ["22:00", "22:30", true], // the same times
    ["22:30", "23:00", false], // starts as it ends
    ["21:30", "22:00", false], // ends as it starts
    ["20:00", "21:00", false], // apart
  ])(
    "%s-%s against 22:00-22:30 overlaps: %s",
    (startTime, endTime, overlap) => {
      const other = { startTime: "22:00", endTime: "22:30" };
      expect(slotsOverlap({ startTime, endTime }, other)).toBe(overlap);
      expect(slotsOverlap(other, { startTime, endTime })).toBe(overlap);
    },
  );

  const SAVED = [
    slot(1, "CLASS", "14:00", "14:45"),
    slot(2, "CLASS", "13:15", "14:00"),
    slot(3, "CLASS", "07:30", "08:00"),
    slot(4, "EXAM", "13:00", "13:59"),
  ];

  it("names the slot it overlaps, as the brief words it", () => {
    expect(
      slotClash({ type: "CLASS", startTime: "13:30", endTime: "13:45" }, SAVED),
    ).toBe("This overlaps the Class slot 01:15 PM – 02:00 PM");
  });

  it("names the earliest slot when it overlaps several", () => {
    expect(
      slotClash({ type: "CLASS", startTime: "13:45", endTime: "14:15" }, SAVED),
    ).toBe("This overlaps the Class slot 01:15 PM – 02:00 PM");
  });

  it("calls an exact copy a copy", () => {
    expect(
      slotClash({ type: "CLASS", startTime: "13:15", endTime: "14:00" }, SAVED),
    ).toBe("This time slot already exists");
  });

  it("lets back-to-back slots and other types share times", () => {
    expect(
      slotClash({ type: "CLASS", startTime: "08:00", endTime: "13:15" }, SAVED),
    ).toBeNull();
    // Exam 13:59-14:30 overlaps the Class slot 14:00-14:45 (another type)
    // and starts as the Exam slot 13:00-13:59 ends.
    expect(
      slotClash({ type: "EXAM", startTime: "13:59", endTime: "14:30" }, SAVED),
    ).toBeNull();
    expect(
      slotClash({ type: "EXAM", startTime: "13:30", endTime: "13:45" }, SAVED),
    ).toBe("This overlaps the Exam slot 01:00 PM – 01:59 PM");
  });

  it("doesn't count the slot being edited, but does count the others", () => {
    const own = {
      type: "CLASS",
      startTime: "13:15",
      endTime: "14:00",
    } as const;
    expect(slotClash(own, SAVED, 2)).toBeNull();
    expect(
      slotClash({ ...own, startTime: "13:00", endTime: "13:30" }, SAVED, 2),
    ).toBeNull();
    // Moved onto the next slot: refused.
    expect(
      slotClash({ ...own, startTime: "14:00", endTime: "14:45" }, SAVED, 2),
    ).toBe("This time slot already exists");
    expect(
      slotClash({ ...own, startTime: "13:30", endTime: "14:15" }, SAVED, 2),
    ).toBe("This overlaps the Class slot 02:00 PM – 02:45 PM");
  });

  it("orders Class slots first, then Exam, each by start time", () => {
    const sorted = [...SAVED, slot(5, "EXAM", "10:00", "10:59")].sort(
      compareSlots,
    );
    expect(sorted.map((s) => s.id)).toEqual([3, 2, 1, 5, 4]);
  });

  it("names a slot by its type and times", () => {
    expect(slotName(slot(9, "EXAM", "22:00", "23:59"))).toBe(
      "Exam slot 10:00 PM – 11:59 PM",
    );
  });
});

describe("time schedule actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    timeSchedule.findMany.mockResolvedValue([]);
    timeSchedule.findUnique.mockResolvedValue({ type: "CLASS" });
    timeSchedule.create.mockResolvedValue({ id: 7 });
    timeSchedule.update.mockResolvedValue({ id: 7 });
    timeSchedule.deleteMany.mockResolvedValue({ count: 1 });
    classRoutine.findMany.mockResolvedValue([]);
    classRoutine.findFirst.mockResolvedValue(null);
    examRoutinePaper.findMany.mockResolvedValue([]);
    examRoutinePaper.findFirst.mockResolvedValue(null);
  });

  it("creates a slot with the parsed values", async () => {
    const result = await createTimeSchedule({ ...GOOD, startTime: " 22:00" });
    expect(result).toEqual({ ok: true, data: { id: 7 } });
    expect(timeSchedule.create).toHaveBeenCalledWith({
      data: GOOD,
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("compares against every slot of the type, inactive ones too", async () => {
    await createTimeSchedule(GOOD);
    expect(timeSchedule.findMany).toHaveBeenCalledWith({
      where: { type: "CLASS" },
      select: { id: true, type: true, startTime: true, endTime: true },
    });
  });

  it("refuses an overlap under Start Time and saves nothing", async () => {
    timeSchedule.findMany.mockResolvedValue([
      slot(1, "CLASS", "22:00", "22:30"),
    ]);
    const result = await createTimeSchedule({
      ...GOOD,
      startTime: "22:15",
      endTime: "22:45",
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        startTime: "This overlaps the Class slot 10:00 PM – 10:30 PM",
      },
    });
    expect(timeSchedule.create).not.toHaveBeenCalled();
  });

  it("refuses an invalid form without reading the table", async () => {
    const result = await createTimeSchedule({ ...GOOD, endTime: "21:00" });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { endTime: "End Time must be later than Start Time" },
    });
    expect(timeSchedule.findMany).not.toHaveBeenCalled();
  });

  it("reads a duplicate key (P2002) as an exact copy", async () => {
    timeSchedule.create.mockRejectedValue(prismaError("P2002"));
    expect(await createTimeSchedule(GOOD)).toMatchObject({
      ok: false,
      fieldErrors: { startTime: "This time slot already exists" },
    });
    expect(logActionError).not.toHaveBeenCalled();
  });

  it("logs any other failure and says the save failed", async () => {
    timeSchedule.create.mockRejectedValue(new Error("connection lost"));
    expect(await createTimeSchedule(GOOD)).toEqual({
      ok: false,
      error: "We couldn't save the time schedule. Please try again.",
    });
    expect(logActionError).toHaveBeenCalledOnce();
  });

  it("saves an edited slot unchanged: it doesn't clash with itself", async () => {
    timeSchedule.findMany.mockResolvedValue([
      slot(7, "CLASS", "22:00", "22:30"),
      slot(8, "CLASS", "22:30", "23:00"),
    ]);
    expect(await updateTimeSchedule(7, GOOD)).toEqual({
      ok: true,
      data: { id: 7 },
    });
    expect(timeSchedule.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: GOOD,
    });
  });

  it("refuses to move an edited slot onto another", async () => {
    timeSchedule.findMany.mockResolvedValue([
      slot(7, "CLASS", "22:00", "22:30"),
      slot(8, "CLASS", "22:30", "23:00"),
    ]);
    expect(
      await updateTimeSchedule(7, {
        ...GOOD,
        startTime: "22:20",
        endTime: "22:40",
      }),
    ).toMatchObject({
      fieldErrors: {
        startTime: "This overlaps the Class slot 10:30 PM – 11:00 PM",
      },
    });
    expect(timeSchedule.update).not.toHaveBeenCalled();
  });

  it("says when the edited slot is gone (P2025)", async () => {
    timeSchedule.update.mockRejectedValue(prismaError("P2025"));
    expect(await updateTimeSchedule(7, GOOD)).toEqual({
      ok: false,
      error: "This time schedule no longer exists",
      code: "NOT_FOUND",
    });
  });

  it.each([0, -1, 1.5, "7", null])("refuses the id %j", async (id) => {
    expect(await updateTimeSchedule(id, GOOD)).toEqual({
      ok: false,
      error: "We couldn't save the time schedule. Please try again.",
    });
    expect(await deleteTimeSchedule(id)).toEqual({
      ok: false,
      error: "We couldn't delete the time schedule. Please try again.",
    });
    expect(timeSchedule.findMany).not.toHaveBeenCalled();
    expect(timeSchedule.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes a slot, or says it is gone already", async () => {
    expect(await deleteTimeSchedule(7)).toEqual({ ok: true });
    expect(timeSchedule.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [7] } },
    });
    timeSchedule.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteTimeSchedule(7)).toEqual({
      ok: false,
      error: "This time schedule no longer exists",
      code: "NOT_FOUND",
    });
  });

  const IN_ROUTINE = {
    ok: false,
    error: "This time slot is used in the class routine and can't be deleted.",
    code: "IN_USE",
  };

  it("refuses to delete a slot the class routine uses (BR-G3)", async () => {
    classRoutine.findMany.mockResolvedValue([{ timeScheduleId: 7 }]);
    expect(await deleteTimeSchedule(7)).toEqual(IN_ROUTINE);
    expect(classRoutine.findMany).toHaveBeenCalledWith({
      where: { timeScheduleId: { in: [7] } },
      select: { timeScheduleId: true },
      distinct: ["timeScheduleId"],
    });
    expect(timeSchedule.deleteMany).not.toHaveBeenCalled();
  });

  it("says so too when the foreign key refuses it (a period added meanwhile)", async () => {
    classRoutine.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ timeScheduleId: 7 }]);
    timeSchedule.deleteMany.mockRejectedValue(prismaError("P2003"));
    expect(await deleteTimeSchedule(7)).toEqual(IN_ROUTINE);
  });

  it("refuses to change the type of a slot the class routine uses", async () => {
    classRoutine.findFirst.mockResolvedValue({ id: 3 });
    expect(await updateTimeSchedule(7, { ...GOOD, type: "EXAM" })).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        type: "This time slot is used in the class routine and can't change type.",
      },
    });
    expect(classRoutine.findFirst).toHaveBeenCalledWith({
      where: { timeScheduleId: 7 },
      select: { id: true },
    });
    expect(timeSchedule.update).not.toHaveBeenCalled();
  });

  it("refuses to delete a slot an exam paper uses (BR-G3)", async () => {
    examRoutinePaper.findMany.mockResolvedValue([{ timeScheduleId: 7 }]);
    expect(await deleteTimeSchedule(7)).toEqual({
      ok: false,
      error: "This time slot is used in the exam routine and can't be deleted.",
      code: "IN_USE",
    });
    expect(examRoutinePaper.findMany).toHaveBeenCalledWith({
      where: { timeScheduleId: { in: [7] } },
      select: { timeScheduleId: true },
      distinct: ["timeScheduleId"],
    });
    expect(timeSchedule.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to change the type of a slot an exam paper uses", async () => {
    timeSchedule.findUnique.mockResolvedValue({ type: "EXAM" });
    examRoutinePaper.findFirst.mockResolvedValue({ id: 5 });
    expect(await updateTimeSchedule(7, GOOD)).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: {
        type: "This time slot is used in the exam routine and can't change type.",
      },
    });
    expect(examRoutinePaper.findFirst).toHaveBeenCalledWith({
      where: { timeScheduleId: 7 },
      select: { id: true },
    });
    expect(timeSchedule.update).not.toHaveBeenCalled();
  });

  it("lets a used slot change its times, and an unused one its type", async () => {
    classRoutine.findFirst.mockResolvedValue({ id: 3 });
    expect(
      await updateTimeSchedule(7, { ...GOOD, endTime: "22:45" }),
    ).toMatchObject({ ok: true });
    // Same type: the routine isn't even asked.
    expect(classRoutine.findFirst).not.toHaveBeenCalled();

    classRoutine.findFirst.mockResolvedValue(null);
    expect(
      await updateTimeSchedule(7, { ...GOOD, type: "EXAM" }),
    ).toMatchObject({ ok: true });
    expect(timeSchedule.update).toHaveBeenCalledTimes(2);
  });
});
