// A-07/A-08 Subject: the form's schema (BR-A2) and the actions' duplicate,
// missing-record and database-error handling, against a mocked table.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as z from "zod";
import { Prisma } from "@/generated/prisma/client";
import { normalizeSubjectCode } from "@/features/academic/subjects/rules";
import { subjectSchema } from "@/features/academic/subjects/schemas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

const subject = {
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
};
// Subject Assign rows that use a subject (the delete check, BR-G3).
const subjectAssignItem = { findMany: vi.fn() };
// The class routine's periods, by subject (the second delete check).
const classRoutine = { findMany: vi.fn() };
// The exam routine's papers, by subject (the third delete check).
const examRoutinePaper = { findMany: vi.fn() };
// Exam assigns, by subject (the fourth delete check).
const examAssign = { groupBy: vi.fn() };
// Homework, by subject (the fifth delete check).
const homework = { groupBy: vi.fn() };
// Subject attendance, by subject (the sixth delete check).
const subjectAttendance = { groupBy: vi.fn() };
vi.mock("@/lib/db", () => ({
  prisma: {
    subject,
    subjectAssignItem,
    classRoutine,
    examRoutinePaper,
    examAssign,
    homework,
    subjectAttendance,
  },
}));

const { revalidatePath } = await import("next/cache");
const { logActionError } = await import("@/lib/errors");
const { createSubject, updateSubject, deleteSubject } =
  await import("@/features/academic/subjects/actions");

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

const GOOD = {
  name: "Advanced Mathematics & Statistics",
  code: "MATH-101",
  category: "MANDATORY",
  type: "THEORY",
  status: "ACTIVE",
};

describe("subjectSchema", () => {
  it("trims the name, collapses its spaces, and saves the code in upper case", () => {
    const result = subjectSchema.safeParse({
      ...GOOD,
      name: "  Physics:   Mechanics  ",
      code: "  zz-test-101 ",
    });
    expect(result.data).toEqual({
      ...GOOD,
      name: "Physics: Mechanics",
      code: "ZZ-TEST-101",
    });
  });

  it("accepts its own output, as the server parses it again", () => {
    const first = subjectSchema.parse(GOOD);
    expect(subjectSchema.parse(first)).toEqual(first);
  });

  it.each([
    ["", "Name is required"],
    ["    ", "Name is required"],
    ["x".repeat(101), "Name must be 100 characters or less"],
  ])("checks the name %j", (name, message) => {
    expect(messages(subjectSchema.safeParse({ ...GOOD, name }))).toEqual([
      message,
    ]);
  });

  it("allows a name of exactly 100 characters", () => {
    const name = "x".repeat(100);
    expect(subjectSchema.parse({ ...GOOD, name }).name).toBe(name);
  });

  it.each([
    ["", "Code is required"],
    ["   ", "Code is required"],
    ["A".repeat(21), "Code must be 20 characters or less"],
    ["MATH 101", "Code can only contain letters, numbers and hyphens"],
    ["MATH_101", "Code can only contain letters, numbers and hyphens"],
    ["MATH/101", "Code can only contain letters, numbers and hyphens"],
    ["MÄTH-1", "Code can only contain letters, numbers and hyphens"],
  ])("checks the code %j", (code, message) => {
    expect(messages(subjectSchema.safeParse({ ...GOOD, code }))[0]).toBe(
      message,
    );
  });

  it("allows codes of letters, numbers and hyphens up to 20 characters", () => {
    for (const code of ["111", "A", "cs-601", "A".repeat(20), "-"]) {
      expect(subjectSchema.safeParse({ ...GOOD, code }).success).toBe(true);
    }
  });

  it.each([
    ["category", "Category is required"],
    ["type", "Type is required"],
    ["status", "Status is required"],
  ])("asks for %s when it is missing or unknown", (field, message) => {
    for (const value of [undefined, "", "OTHER", "mandatory"]) {
      const result = subjectSchema.safeParse({ ...GOOD, [field]: value });
      expect(messages(result)).toEqual([message]);
    }
  });

  it("allows each category with each type", () => {
    for (const category of ["MANDATORY", "OPTIONAL"]) {
      for (const type of ["THEORY", "PRACTICAL"]) {
        const result = subjectSchema.safeParse({ ...GOOD, category, type });
        expect(result.data).toMatchObject({ category, type });
      }
    }
  });
});

describe("normalizeSubjectCode", () => {
  it("trims and upper-cases", () => {
    expect(normalizeSubjectCode(" phy-201\t")).toBe("PHY-201");
  });
});

describe("subject actions", () => {
  const DUPLICATE = {
    ok: false,
    error: "Check the highlighted fields.",
    fieldErrors: { code: "A subject with this code already exists" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    subject.findFirst.mockResolvedValue(null);
    subject.create.mockResolvedValue({ id: 7 });
    subject.update.mockResolvedValue({ id: 7 });
    subject.deleteMany.mockResolvedValue({ count: 1 });
    subjectAssignItem.findMany.mockResolvedValue([]);
    classRoutine.findMany.mockResolvedValue([]);
    examRoutinePaper.findMany.mockResolvedValue([]);
    examAssign.groupBy.mockResolvedValue([]);
    homework.groupBy.mockResolvedValue([]);
    subjectAttendance.groupBy.mockResolvedValue([]);
  });

  it("creates a subject with the normalized values", async () => {
    expect(
      await createSubject({ ...GOOD, code: "math-101", name: " Maths  1 " }),
    ).toEqual({ ok: true, data: { id: 7 } });
    expect(subject.findFirst).toHaveBeenCalledWith({
      where: { code: "MATH-101" },
      select: { id: true },
    });
    expect(subject.create).toHaveBeenCalledWith({
      data: { ...GOOD, name: "Maths 1" },
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/academic/subjects");
  });

  it("refuses a code another subject has, and writes nothing", async () => {
    subject.findFirst.mockResolvedValue({ id: 3 });
    expect(await createSubject(GOOD)).toEqual(DUPLICATE);
    expect(subject.create).not.toHaveBeenCalled();
  });

  it("says the same when the unique index refuses it (saved meanwhile)", async () => {
    subject.create.mockRejectedValue(prismaError("P2002"));
    expect(await createSubject(GOOD)).toMatchObject({
      fieldErrors: DUPLICATE.fieldErrors,
    });
    subject.update.mockRejectedValue(prismaError("P2002"));
    expect(await updateSubject(7, GOOD)).toMatchObject({
      fieldErrors: DUPLICATE.fieldErrors,
    });
    expect(logActionError).not.toHaveBeenCalled();
  });

  it("on update, its own code doesn't count as a duplicate", async () => {
    expect(await updateSubject(7, GOOD)).toEqual({ ok: true, data: { id: 7 } });
    expect(subject.findFirst).toHaveBeenCalledWith({
      where: { code: "MATH-101", id: { not: 7 } },
      select: { id: true },
    });
    expect(subject.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: GOOD,
    });
  });

  it("a subject deleted meanwhile: no longer exists", async () => {
    subject.update.mockRejectedValue(prismaError("P2025"));
    expect(await updateSubject(7, GOOD)).toEqual({
      ok: false,
      error: "This subject no longer exists",
      code: "NOT_FOUND",
    });
    subject.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteSubject(7)).toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns field messages for bad input without touching the table", async () => {
    const result = await createSubject({ ...GOOD, code: "", name: "" });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { code: "Code is required", name: "Name is required" },
    });
    expect(subject.findFirst).not.toHaveBeenCalled();
    expect(await updateSubject("abc", GOOD)).toMatchObject({ ok: false });
    expect(subject.update).not.toHaveBeenCalled();
  });

  it("hides any other database error behind a plain message, and logs it", async () => {
    subject.create.mockRejectedValue(new Error("connection lost"));
    const result = await createSubject(GOOD);
    expect(result).toEqual({
      ok: false,
      error: "We couldn't save the subject. Please try again.",
    });
    expect(JSON.stringify(result)).not.toContain("connection");
    expect(logActionError).toHaveBeenCalledWith(
      "create subject",
      expect.any(Error),
    );
  });

  it("deletes a subject", async () => {
    expect(await deleteSubject(7)).toEqual({ ok: true });
    expect(subject.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [7] } },
    });
  });

  it("refuses to delete a subject used in Subject Assign (BR-G3)", async () => {
    subjectAssignItem.findMany.mockResolvedValueOnce([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in Subject Assign and can't be deleted.",
      code: "IN_USE",
    });
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a subject the class routine uses (its Subject Assign row gone)", async () => {
    classRoutine.findMany.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in the class routine and can't be deleted.",
      code: "IN_USE",
    });
    expect(classRoutine.findMany).toHaveBeenCalledWith({
      where: { subjectId: { in: [7] } },
      select: { subjectId: true },
      distinct: ["subjectId"],
    });
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("names Subject Assign first when both use the subject", async () => {
    subjectAssignItem.findMany.mockResolvedValue([{ subjectId: 7 }]);
    classRoutine.findMany.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toMatchObject({
      error: "This subject is used in Subject Assign and can't be deleted.",
    });
  });

  it("refuses a subject an exam paper uses, after Subject Assign and the class routine", async () => {
    examRoutinePaper.findMany.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in the exam routine and can't be deleted.",
      code: "IN_USE",
    });
    expect(examRoutinePaper.findMany).toHaveBeenCalledWith({
      where: { subjectId: { in: [7] } },
      select: { subjectId: true },
      distinct: ["subjectId"],
    });
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a subject an exam assign uses, after the exam routine", async () => {
    examAssign.groupBy.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in exam assigns and can't be deleted.",
      code: "IN_USE",
    });
    expect(examAssign.groupBy).toHaveBeenCalledWith({
      by: ["subjectId"],
      where: { subjectId: { in: [7] } },
    });
    expect(examRoutinePaper.findMany).toHaveBeenCalled();
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a subject a homework uses, after exam assigns", async () => {
    homework.groupBy.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in homework and can't be deleted.",
      code: "IN_USE",
    });
    expect(homework.groupBy).toHaveBeenCalledWith({
      by: ["subjectId"],
      where: { subjectId: { in: [7] } },
    });
    expect(examAssign.groupBy).toHaveBeenCalled();
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a subject with subject attendance, after homework", async () => {
    subjectAttendance.groupBy.mockResolvedValue([{ subjectId: 7 }]);
    expect(await deleteSubject(7)).toEqual({
      ok: false,
      error: "This subject is used in attendance and can't be deleted.",
      code: "IN_USE",
    });
    expect(subjectAttendance.groupBy).toHaveBeenCalledWith({
      by: ["subjectId"],
      where: { subjectId: { in: [7] } },
    });
    expect(homework.groupBy).toHaveBeenCalled();
    expect(subject.deleteMany).not.toHaveBeenCalled();
  });

  it("says so too when the foreign key refuses it (P2003)", async () => {
    subject.deleteMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("foreign key", {
        code: "P2003",
        clientVersion: "test",
      }),
    );
    expect(await deleteSubject(7)).toMatchObject({
      ok: false,
      code: "IN_USE",
    });
  });
});
