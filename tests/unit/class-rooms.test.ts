// A-13 Class Room: the form's schema (BR-A6) and the actions' duplicate,
// missing-record, in-use (the class routine) and database-error handling,
// against a mocked table.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as z from "zod";
import { Prisma } from "@/generated/prisma/client";
import { readCapacity } from "@/features/academic/class-rooms/rules";
import { classRoomSchema } from "@/features/academic/class-rooms/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const classRoom = {
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
};
// The class routine's periods, by the room they use.
const classRoutine = { findMany: vi.fn() };
// The exam routine's papers, by the room they use.
const examRoutinePaper = { findMany: vi.fn() };
vi.mock("@/lib/db", () => ({
  prisma: { classRoom, classRoutine, examRoutinePaper },
}));

const { revalidatePath } = await import("next/cache");
const { logActionError } = await import("@/lib/errors");
const { createClassRoom, updateClassRoom, deleteClassRoom } =
  await import("@/features/academic/class-rooms/actions");

function messages(result: z.ZodSafeParseResult<unknown>): string[] {
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

const GOOD = { roomNo: "101", capacity: "45", status: "ACTIVE" };
const SAVED = { roomNo: "101", capacity: 45, status: "ACTIVE" };

describe("classRoomSchema", () => {
  it("trims the Room No, collapses its spaces, and reads the capacity", () => {
    const result = classRoomSchema.safeParse({
      ...GOOD,
      roomNo: "  Lab   2 ",
      capacity: " 045 ",
    });
    expect(result.data).toEqual({ ...SAVED, roomNo: "Lab 2" });
  });

  it("accepts its own output, as the server parses it again", () => {
    const first = classRoomSchema.parse(GOOD);
    expect(classRoomSchema.parse(first)).toEqual(first);
  });

  it.each([
    ["", "Room No is required"],
    ["   ", "Room No is required"],
    ["x".repeat(21), "Room No must be 20 characters or less"],
  ])("checks the Room No %j", (roomNo, message) => {
    expect(messages(classRoomSchema.safeParse({ ...GOOD, roomNo }))).toEqual([
      message,
    ]);
  });

  it("allows a Room No of exactly 20 characters", () => {
    const roomNo = "R".repeat(20);
    expect(classRoomSchema.parse({ ...GOOD, roomNo }).roomNo).toBe(roomNo);
  });

  it.each([
    ["", "Capacity is required"],
    ["   ", "Capacity is required"],
    [undefined, "Capacity is required"],
    ["abc", "Capacity must be a whole number"],
    ["1.5", "Capacity must be a whole number"],
    ["1e3", "Capacity must be a whole number"],
    ["+5", "Capacity must be a whole number"],
    ["4 5", "Capacity must be a whole number"],
    [1.5, "Capacity must be a whole number"],
    ["0", "Capacity must be between 1 and 1000"],
    ["-5", "Capacity must be between 1 and 1000"],
    ["1001", "Capacity must be between 1 and 1000"],
    ["99999999999999999999", "Capacity must be between 1 and 1000"],
    [0, "Capacity must be between 1 and 1000"],
  ])("checks the capacity %j", (capacity, message) => {
    expect(messages(classRoomSchema.safeParse({ ...GOOD, capacity }))).toEqual([
      message,
    ]);
  });

  it("allows 1 and 1000, as text or number", () => {
    for (const capacity of ["1", "1000", 1, 1000]) {
      expect(classRoomSchema.safeParse({ ...GOOD, capacity }).success).toBe(
        true,
      );
    }
  });

  it("asks for a status", () => {
    for (const status of [undefined, "", "OPEN"]) {
      expect(messages(classRoomSchema.safeParse({ ...GOOD, status }))).toEqual([
        "Status is required",
      ]);
    }
  });
});

describe("readCapacity", () => {
  it("gives the number, or the message", () => {
    expect(readCapacity("35")).toEqual({ ok: true, capacity: 35 });
    expect(readCapacity("x")).toEqual({
      ok: false,
      message: "Capacity must be a whole number",
    });
  });
});

describe("class room actions", () => {
  const DUPLICATE = {
    ok: false,
    error: "Check the highlighted fields.",
    fieldErrors: { roomNo: "A class room with this Room No already exists" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    classRoom.findFirst.mockResolvedValue(null);
    classRoom.create.mockResolvedValue({ id: 4 });
    classRoom.update.mockResolvedValue({ id: 4 });
    classRoom.deleteMany.mockResolvedValue({ count: 1 });
    classRoutine.findMany.mockResolvedValue([]);
    examRoutinePaper.findMany.mockResolvedValue([]);
  });

  it("creates a room with the parsed values", async () => {
    expect(await createClassRoom({ ...GOOD, roomNo: " 101 " })).toEqual({
      ok: true,
      data: { id: 4 },
    });
    expect(classRoom.findFirst).toHaveBeenCalledWith({
      where: { roomNo: "101" },
      select: { id: true },
    });
    expect(classRoom.create).toHaveBeenCalledWith({
      data: SAVED,
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/academic/class-rooms");
  });

  it("refuses a Room No another room has, and writes nothing", async () => {
    classRoom.findFirst.mockResolvedValue({ id: 2 });
    expect(await createClassRoom(GOOD)).toEqual(DUPLICATE);
    expect(classRoom.create).not.toHaveBeenCalled();
  });

  it("says the same when the unique index refuses it (saved meanwhile)", async () => {
    classRoom.create.mockRejectedValue(prismaError("P2002"));
    expect(await createClassRoom(GOOD)).toEqual(DUPLICATE);
    classRoom.update.mockRejectedValue(prismaError("P2002"));
    expect(await updateClassRoom(4, GOOD)).toEqual(DUPLICATE);
    expect(logActionError).not.toHaveBeenCalled();
  });

  it("on update, its own Room No doesn't count as a duplicate", async () => {
    expect(await updateClassRoom(4, GOOD)).toEqual({
      ok: true,
      data: { id: 4 },
    });
    expect(classRoom.findFirst).toHaveBeenCalledWith({
      where: { roomNo: "101", id: { not: 4 } },
      select: { id: true },
    });
    expect(classRoom.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: SAVED,
    });
  });

  it("a room deleted meanwhile: no longer exists", async () => {
    classRoom.update.mockRejectedValue(prismaError("P2025"));
    expect(await updateClassRoom(4, GOOD)).toEqual({
      ok: false,
      error: "This class room no longer exists",
      code: "NOT_FOUND",
    });
    classRoom.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteClassRoom(4)).toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns field messages for bad input without touching the table", async () => {
    expect(
      await createClassRoom({ roomNo: "", capacity: "0", status: "ACTIVE" }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        roomNo: "Room No is required",
        capacity: "Capacity must be between 1 and 1000",
      },
    });
    expect(classRoom.findFirst).not.toHaveBeenCalled();
    expect(await updateClassRoom("x", GOOD)).toMatchObject({ ok: false });
    expect(classRoom.update).not.toHaveBeenCalled();
  });

  it("hides any other database error behind a plain message, and logs it", async () => {
    classRoom.update.mockRejectedValue(new Error("connection lost"));
    const result = await updateClassRoom(4, GOOD);
    expect(result).toEqual({
      ok: false,
      error: "We couldn't save the class room. Please try again.",
    });
    expect(logActionError).toHaveBeenCalledWith(
      "update class room",
      expect.any(Error),
    );
  });

  it("deletes a room", async () => {
    expect(await deleteClassRoom(4)).toEqual({ ok: true });
    expect(classRoom.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [4] } },
    });
  });

  const IN_ROUTINE = {
    ok: false,
    error: "This room is used in the class routine and can't be deleted.",
    code: "IN_USE",
  };

  it("refuses a room the class routine uses, and deletes nothing", async () => {
    classRoutine.findMany.mockResolvedValue([{ classRoomId: 4 }]);
    expect(await deleteClassRoom(4)).toEqual(IN_ROUTINE);
    expect(classRoutine.findMany).toHaveBeenCalledWith({
      where: { classRoomId: { in: [4] } },
      select: { classRoomId: true },
      distinct: ["classRoomId"],
    });
    expect(classRoom.deleteMany).not.toHaveBeenCalled();
  });

  it("says so too when the foreign key refuses it (a period added meanwhile)", async () => {
    classRoutine.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ classRoomId: 4 }]);
    classRoom.deleteMany.mockRejectedValue(prismaError("P2003"));
    expect(await deleteClassRoom(4)).toEqual(IN_ROUTINE);
  });

  const IN_EXAMS = {
    ok: false,
    error: "This room is used in the exam routine and can't be deleted.",
    code: "IN_USE",
  };

  it("refuses a room an exam paper uses, after the class routine's check", async () => {
    examRoutinePaper.findMany.mockResolvedValue([{ classRoomId: 4 }]);
    expect(await deleteClassRoom(4)).toEqual(IN_EXAMS);
    expect(classRoutine.findMany).toHaveBeenCalled();
    expect(examRoutinePaper.findMany).toHaveBeenCalledWith({
      where: { classRoomId: { in: [4] } },
      select: { classRoomId: true },
      distinct: ["classRoomId"],
    });
    expect(classRoom.deleteMany).not.toHaveBeenCalled();
  });

  it("names the exam routine when the foreign key refuses it (a paper added meanwhile)", async () => {
    examRoutinePaper.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ classRoomId: 4 }]);
    classRoom.deleteMany.mockRejectedValue(prismaError("P2003"));
    expect(await deleteClassRoom(4)).toEqual(IN_EXAMS);
  });
});
