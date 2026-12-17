// A-18 Exam Type: its messages, and its server actions and queries against
// an in-memory exam_type table that compares names ignoring case, as the
// utf8mb4_unicode_ci column does. The shared name rules themselves are
// tested in name-status.test.ts and name-status-crud.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import type { NameStatusRow } from "@/lib/name-status";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

type Where = { name?: string };
type Select = Partial<Record<keyof NameStatusRow, true>>;
type Page = { skip?: number; take?: number };

let rows: NameStatusRow[] = [];
let nextId = 1;
let failNextCreate: Prisma.PrismaClientKnownRequestError | null = null;

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

const examType = {
  count: vi.fn(async () => rows.length),
  findMany: vi.fn(async (args: { where?: Where; select: Select } & Page) => {
    const where = args.where ?? {};
    const found = [...rows]
      .sort((a, b) => a.id - b.id)
      .filter(
        (row) =>
          where.name === undefined ||
          row.name.toLowerCase() === where.name.toLowerCase(),
      )
      .map((row) =>
        Object.fromEntries(
          Object.keys(args.select).map((key) => [
            key,
            row[key as keyof NameStatusRow],
          ]),
        ),
      );
    const skip = args.skip ?? 0;
    return found.slice(
      skip,
      args.take === undefined ? undefined : skip + args.take,
    );
  }),
  create: vi.fn(async ({ data }: { data: Omit<NameStatusRow, "id"> }) => {
    if (failNextCreate) {
      const error = failNextCreate;
      failNextCreate = null;
      throw error;
    }
    const row = { id: nextId++, ...data };
    rows.push(row);
    return { id: row.id };
  }),
  update: vi.fn(
    async (args: {
      where: { id: number };
      data: Omit<NameStatusRow, "id">;
    }) => {
      const row = rows.find((r) => r.id === args.where.id);
      if (!row) throw prismaError("P2025");
      Object.assign(row, args.data);
      return { id: row.id };
    },
  ),
  deleteMany: vi.fn(async (args: { where: { id: { in: number[] } } }) => {
    const before = rows.length;
    rows = rows.filter((row) => !args.where.id.in.includes(row.id));
    return { count: before - rows.length };
  }),
};
// The exam routines, by exam type (the delete check, BR-G3).
const examRoutine = { findMany: vi.fn() };
// The exam assigns, by exam type (asked with the routines).
const examAssign = { groupBy: vi.fn() };
vi.mock("@/lib/db", () => ({ prisma: { examType, examRoutine, examAssign } }));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const { nameStatusMessages } = await import("@/lib/name-status");
const { EXAM_TYPE_NOUNS, EXAMINATION_PATH } =
  await import("@/features/examination/entities");
const actions = await import("@/features/examination/exam-types/actions");
const { listExamTypes } =
  await import("@/features/examination/exam-types/queries");

const m = nameStatusMessages(EXAM_TYPE_NOUNS);
const PATH = "/admin/examination/exam-types";
const CHECK = "Check the highlighted fields.";
const IN_USE_MESSAGE =
  "This exam type is used by exam routines or exam assigns and can't be deleted.";

function seed(...records: Omit<NameStatusRow, "id">[]): void {
  rows = records.map((record, index) => ({ id: index + 1, ...record }));
  nextId = rows.length + 1;
}

beforeEach(() => {
  vi.clearAllMocks();
  examRoutine.findMany.mockResolvedValue([]);
  examAssign.groupBy.mockResolvedValue([]);
  failNextCreate = null;
  seed(
    { name: "First Term Exam", status: "ACTIVE" },
    { name: "Mid Term Exam", status: "INACTIVE" },
  );
});

describe("Exam Type words", () => {
  it("uses the design's titles and the shared messages", () => {
    expect(EXAMINATION_PATH.examTypes).toBe(PATH);
    expect(m).toMatchObject({
      addTitle: "Add Exam Type",
      editTitle: "Edit Exam Type",
      duplicate: "An exam type with this name already exists",
      created: "Exam type created successfully",
      updated: "Exam type updated successfully",
      deleted: "Exam type deleted successfully",
      notFound: "This exam type no longer exists",
      confirmDelete: "Delete this exam type?",
      cannotUndo: "This cannot be undone.",
    });
  });
});

describe("createExamType", () => {
  it.each([
    "first term exam",
    "First Term Exam ",
    "FIRST TERM EXAM",
    "  fIrSt TeRm ExAm  ",
    "First Term Exam\t",
  ])(
    "refuses %j while “First Term Exam” exists, and saves nothing",
    async (name) => {
      const result = await actions.createExamType({ name, status: "ACTIVE" });
      expect(result).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { name: m.duplicate },
      });
      expect(examType.create).not.toHaveBeenCalled();
      expect(rows).toHaveLength(2);
    },
  );

  it("refuses a name that differs only in its spacing", async () => {
    const result = await actions.createExamType({
      name: " mid   term exam ",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: m.duplicate },
    });
    expect(examType.create).not.toHaveBeenCalled();
  });

  it("saves the name trimmed, with single spaces, and refreshes the list", async () => {
    const result = await actions.createExamType({
      name: "  ZZ   Test \t Exam  ",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 3 } });
    expect(rows.at(-1)).toEqual({
      id: 3,
      name: "ZZ Test Exam",
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("accepts 100 characters and refuses 101, empty and a missing status", async () => {
    const hundred = "x".repeat(100);
    expect(
      await actions.createExamType({ name: hundred, status: "ACTIVE" }),
    ).toEqual({ ok: true, data: { id: 3 } });

    for (const [input, field, message] of [
      [
        { name: "y".repeat(101), status: "ACTIVE" },
        "name",
        "Name must be 100 characters or less",
      ],
      [{ name: "", status: "ACTIVE" }, "name", "Name is required"],
      [{ name: "   ", status: "ACTIVE" }, "name", "Name is required"],
      [{ status: "ACTIVE" }, "name", "Name is required"],
      [{ name: "Final Exam" }, "status", "Status is required"],
      [{ name: "Final Exam", status: "" }, "status", "Status is required"],
      [
        { name: "Final Exam", status: "ARCHIVED" },
        "status",
        "Status is required",
      ],
    ] as const) {
      const result = await actions.createExamType(input);
      expect(result).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { [field]: message },
      });
    }
    expect(rows).toHaveLength(3);
  });

  it("reports the unique index's refusal (P2002) as the duplicate message", async () => {
    failNextCreate = prismaError("P2002");
    const result = await actions.createExamType({
      name: "Final Exam",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: { name: m.duplicate },
    });
  });
});

describe("updateExamType", () => {
  it("changes the same record and never adds one", async () => {
    const result = await actions.updateExamType(1, {
      name: "Half Yearly Exam",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(rows).toEqual([
      { id: 1, name: "Half Yearly Exam", status: "INACTIVE" },
      { id: 2, name: "Mid Term Exam", status: "INACTIVE" },
    ]);
    expect(examType.create).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("lets a record keep its own name, or change only its case", async () => {
    expect(
      await actions.updateExamType(1, {
        name: "First Term Exam",
        status: "INACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(
      await actions.updateExamType(1, {
        name: " FIRST TERM EXAM ",
        status: "ACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(rows[0]).toEqual({
      id: 1,
      name: "FIRST TERM EXAM",
      status: "ACTIVE",
    });
  });

  it.each(["mid term exam", "  MID   Term Exam "])(
    "refuses another record's name, %j",
    async (name) => {
      const result = await actions.updateExamType(1, {
        name,
        status: "ACTIVE",
      });
      expect(result).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { name: m.duplicate },
      });
      expect(rows[0]).toEqual({
        id: 1,
        name: "First Term Exam",
        status: "ACTIVE",
      });
    },
  );

  it("checks the name and status on update too", async () => {
    for (const [input, field, message] of [
      [{ name: "", status: "ACTIVE" }, "name", "Name is required"],
      [
        { name: "z".repeat(101), status: "ACTIVE" },
        "name",
        "Name must be 100 characters or less",
      ],
      [{ name: "Final Exam", status: "" }, "status", "Status is required"],
    ] as const) {
      expect(await actions.updateExamType(1, input)).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { [field]: message },
      });
    }
    expect(examType.update).not.toHaveBeenCalled();
  });

  it("says the record is gone when another tab deleted it", async () => {
    const result = await actions.updateExamType(99, {
      name: "Anything",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "This exam type no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });
});

describe("deleteExamType", () => {
  it("really deletes the record and refreshes the list", async () => {
    expect(await actions.deleteExamType(2)).toEqual({ ok: true });
    expect(rows.map((row) => row.name)).toEqual(["First Term Exam"]);
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("says the record is gone when it was deleted already", async () => {
    expect(await actions.deleteExamType(2)).toEqual({ ok: true });
    expect(await actions.deleteExamType(2)).toEqual({
      ok: false,
      error: "This exam type no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("refuses an exam type an exam routine uses, and keeps it", async () => {
    examRoutine.findMany.mockResolvedValue([{ examTypeId: 2 }]);
    expect(await actions.deleteExamType(2)).toEqual({
      ok: false,
      error: IN_USE_MESSAGE,
      code: "IN_USE",
    });
    expect(examRoutine.findMany).toHaveBeenCalledWith({
      where: { examTypeId: { in: [2] } },
      select: { examTypeId: true },
      distinct: ["examTypeId"],
    });
    expect(examType.deleteMany).not.toHaveBeenCalled();
  });

  it("says so too when the foreign key refuses it (a routine added meanwhile)", async () => {
    examRoutine.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ examTypeId: 2 }]);
    examType.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteExamType(2)).toMatchObject({
      error: IN_USE_MESSAGE,
      code: "IN_USE",
    });
  });

  it("refuses an exam type an exam assign uses, and keeps it", async () => {
    examAssign.groupBy.mockResolvedValue([{ examTypeId: 2 }]);
    expect(await actions.deleteExamType(2)).toEqual({
      ok: false,
      error: IN_USE_MESSAGE,
      code: "IN_USE",
    });
    expect(examAssign.groupBy).toHaveBeenCalledWith({
      by: ["examTypeId"],
      where: { examTypeId: { in: [2] } },
    });
    expect(examType.deleteMany).not.toHaveBeenCalled();
  });

  it("says so too when the foreign key refuses it (an exam assign added meanwhile)", async () => {
    examAssign.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ examTypeId: 2 }]);
    examType.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteExamType(2)).toMatchObject({
      error: IN_USE_MESSAGE,
      code: "IN_USE",
    });
  });

  it("has no bulk delete: the design has no row checkboxes", () => {
    expect(Object.keys(actions).sort()).toEqual([
      "createExamType",
      "deleteExamType",
      "updateExamType",
    ]);
  });
});

describe("listExamTypes", () => {
  it("lists the rows oldest first, 10 a page, as the other name + status pages", async () => {
    seed(
      ...Array.from({ length: 12 }, (_, i) => ({
        name: `Exam ${i + 1}`,
        status: "ACTIVE" as const,
      })),
    );
    const page2 = await listExamTypes({ page: "2" });
    expect(page2.rows.map((row) => row.name)).toEqual(["Exam 11", "Exam 12"]);
    expect(examType.findMany).toHaveBeenLastCalledWith({
      select: { id: true, name: true, status: true },
      orderBy: { id: "asc" },
      skip: 10,
      take: 10,
    });
  });
});
