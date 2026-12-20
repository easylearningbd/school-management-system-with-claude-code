// A-33 Student Category: its messages, and its server actions and queries
// against an in-memory student_category table that compares names ignoring
// case, as the utf8mb4_unicode_ci column does. The shared name rules
// themselves are tested in name-status.test.ts and name-status-crud.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import type { NameStatusRow } from "@/lib/name-status";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

type Where = { name?: string; status?: string };
type Select = Partial<Record<keyof NameStatusRow, true>>;

let rows: NameStatusRow[] = [];
let nextId = 1;
let failNextCreate: Prisma.PrismaClientKnownRequestError | null = null;

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

const studentCategory = {
  count: vi.fn(async () => rows.length),
  findMany: vi.fn(async (args: { where?: Where; select: Select }) => {
    const where = args.where ?? {};
    return [...rows]
      .sort((a, b) => a.id - b.id)
      .filter(
        (row) =>
          (where.name === undefined ||
            row.name.toLowerCase() === where.name.toLowerCase()) &&
          (where.status === undefined || row.status === where.status),
      )
      .map((row) =>
        Object.fromEntries(
          Object.keys(args.select).map((key) => [
            key,
            row[key as keyof NameStatusRow],
          ]),
        ),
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
// The categories that students have (student.student_category_id).
let usedCategoryIds: number[] = [];
const student = {
  findMany: vi.fn(
    async (args: { where: { studentCategoryId: { in: number[] } } }) =>
      usedCategoryIds
        .filter((id) => args.where.studentCategoryId.in.includes(id))
        .map((studentCategoryId) => ({ studentCategoryId })),
  ),
};
// The categories that fees assigns filter by (fees_assign.student_category_id).
let assignCategoryIds: number[] = [];
const feesAssign = {
  findMany: vi.fn(
    async (args: { where: { studentCategoryId: { in: number[] } } }) =>
      assignCategoryIds
        .filter((id) => args.where.studentCategoryId.in.includes(id))
        .map((studentCategoryId) => ({ studentCategoryId })),
  ),
};
vi.mock("@/lib/db", () => ({
  prisma: { studentCategory, student, feesAssign },
}));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const { nameStatusMessages } = await import("@/lib/name-status");
const { STUDENT_CATEGORY_NOUNS, STUDENTS_PATH } =
  await import("@/features/students/entities");
const actions = await import("@/features/students/categories/actions");
const { listActiveStudentCategories } =
  await import("@/features/students/categories/queries");

const m = nameStatusMessages(STUDENT_CATEGORY_NOUNS);
const PATH = "/admin/students/categories";

function seed(...records: Omit<NameStatusRow, "id">[]): void {
  rows = records.map((record, index) => ({ id: index + 1, ...record }));
  nextId = rows.length + 1;
}

beforeEach(() => {
  vi.clearAllMocks();
  failNextCreate = null;
  seed(
    { name: "Regular", status: "ACTIVE" },
    { name: "Irregular", status: "INACTIVE" },
  );
});

describe("Student Category words", () => {
  it("uses the design's titles and the brief's messages", () => {
    expect(STUDENTS_PATH.categories).toBe(PATH);
    expect(m).toMatchObject({
      addTitle: "Add Student Category",
      editTitle: "Edit Student Category",
      duplicate: "A student category with this name already exists",
      created: "Student category created successfully",
      updated: "Student category updated successfully",
      deleted: "Student category deleted successfully",
      notFound: "This student category no longer exists",
      confirmDelete: "Delete this student category?",
      cannotUndo: "This cannot be undone.",
    });
  });
});

describe("createStudentCategory", () => {
  it.each(["regular", "Regular ", "REGULAR", "  rEgUlAr  ", "Regular\t"])(
    "refuses %j while “Regular” exists, and saves nothing",
    async (name) => {
      const result = await actions.createStudentCategory({
        name,
        status: "ACTIVE",
      });
      expect(result).toEqual({
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: {
          name: "A student category with this name already exists",
        },
      });
      expect(studentCategory.create).not.toHaveBeenCalled();
      expect(rows).toHaveLength(2);
    },
  );

  it("saves the name trimmed, with single spaces, and refreshes the list", async () => {
    const result = await actions.createStudentCategory({
      name: "  ZZ   Test \t Category  ",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 3 } });
    expect(rows.at(-1)).toEqual({
      id: 3,
      name: "ZZ Test Category",
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("accepts 100 characters and refuses 101, empty and a missing status", async () => {
    const hundred = "x".repeat(100);
    expect(
      await actions.createStudentCategory({ name: hundred, status: "ACTIVE" }),
    ).toEqual({ ok: true, data: { id: 3 } });

    for (const [input, field, message] of [
      [
        { name: "y".repeat(101), status: "ACTIVE" },
        "name",
        "Name must be 100 characters or less",
      ],
      [{ name: "   ", status: "ACTIVE" }, "name", "Name is required"],
      [{ name: "Day Scholar" }, "status", "Status is required"],
      [{ name: "Day Scholar", status: "" }, "status", "Status is required"],
    ] as const) {
      const result = await actions.createStudentCategory(input);
      expect(result).toEqual({
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: { [field]: message },
      });
    }
    expect(rows).toHaveLength(3);
  });

  it("reports the unique index's refusal (P2002) as the duplicate message", async () => {
    failNextCreate = prismaError("P2002");
    const result = await actions.createStudentCategory({
      name: "General Day Scholar",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: m.duplicate },
    });
  });
});

describe("updateStudentCategory", () => {
  it("changes the same record and never adds one", async () => {
    const result = await actions.updateStudentCategory(1, {
      name: "Regular Day",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(rows).toEqual([
      { id: 1, name: "Regular Day", status: "INACTIVE" },
      { id: 2, name: "Irregular", status: "INACTIVE" },
    ]);
    expect(studentCategory.create).not.toHaveBeenCalled();
  });

  it("lets a record keep its own name, in any case", async () => {
    expect(
      await actions.updateStudentCategory(1, {
        name: " REGULAR ",
        status: "ACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(rows[0]).toMatchObject({ name: "REGULAR" });
  });

  it("refuses another record's name", async () => {
    const result = await actions.updateStudentCategory(1, {
      name: "irregular",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: m.duplicate },
    });
    expect(rows[0]).toMatchObject({ name: "Regular", status: "ACTIVE" });
  });

  it("says the record is gone when another tab deleted it", async () => {
    const result = await actions.updateStudentCategory(99, {
      name: "Anything",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "This student category no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });
});

describe("deleteStudentCategory", () => {
  it("really deletes a record no student has", async () => {
    usedCategoryIds = [1];
    expect(await actions.deleteStudentCategory(2)).toEqual({ ok: true });
    expect(rows.map((row) => row.name)).toEqual(["Regular"]);
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    usedCategoryIds = [];
  });

  it("refuses a category that students have (BR-G3)", async () => {
    usedCategoryIds = [2];
    expect(await actions.deleteStudentCategory(2)).toEqual({
      ok: false,
      error: "This student category is used by students and can't be deleted.",
      code: "IN_USE",
    });
    expect(rows).toHaveLength(2);
    usedCategoryIds = [];
  });

  it("refuses a category a fees assign filters by (BR-G3), after the students' check", async () => {
    assignCategoryIds = [2];
    expect(await actions.deleteStudentCategory(2)).toEqual({
      ok: false,
      error: "This student category has fees assigned and can't be deleted.",
      code: "IN_USE",
    });
    expect(rows).toHaveLength(2);
    usedCategoryIds = [2];
    expect(await actions.deleteStudentCategory(2)).toMatchObject({
      error: "This student category is used by students and can't be deleted.",
    });
    usedCategoryIds = [];
    assignCategoryIds = [];
  });

  it("says the record is gone when it was deleted already", async () => {
    expect(await actions.deleteStudentCategory(2)).toEqual({ ok: true });
    expect(await actions.deleteStudentCategory(2)).toEqual({
      ok: false,
      error: "This student category no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("has no bulk delete: the design has no row checkboxes", () => {
    expect(Object.keys(actions).sort()).toEqual([
      "createStudentCategory",
      "deleteStudentCategory",
      "updateStudentCategory",
    ]);
  });
});

describe("listActiveStudentCategories (Student Create's dropdown)", () => {
  it("offers the active categories only (BR-G2), in the list's order", async () => {
    seed(
      { name: "Merit Scholar", status: "ACTIVE" },
      { name: "Irregular", status: "INACTIVE" },
      { name: "Regular", status: "ACTIVE" },
    );
    expect(await listActiveStudentCategories()).toEqual([
      { id: 1, name: "Merit Scholar" },
      { id: 3, name: "Regular" },
    ]);
    expect(studentCategory.findMany).toHaveBeenCalledWith({
      where: { status: "ACTIVE" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    });
  });
});
