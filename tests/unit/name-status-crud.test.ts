// The shared list / create / update / delete helpers, against an in-memory
// table that behaves like the real one (names compared ignoring case, as the
// utf8mb4_unicode_ci column does). No database.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import type { NameStatusRow } from "@/lib/name-status";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));

const { revalidatePath } = await import("next/cache");
const { logActionError } = await import("@/lib/errors");
const crud = await import("@/lib/name-status-crud");

const PATH = "/admin/academic/classes";
const NOUNS = { singular: "class", plural: "classes", title: "Class" };

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

function fakeTable(initial: readonly NameStatusRow[] = []) {
  let rows: NameStatusRow[] = initial.map((row) => ({ ...row }));
  let nextId = Math.max(0, ...rows.map((row) => row.id)) + 1;
  const table = {
    rows: () => rows,
    count: vi.fn(async () => rows.length),
    findMany: vi.fn(
      async (args: {
        where?: { name: string };
        skip?: number;
        take?: number;
      }) => {
        let found = [...rows].sort((a, b) => a.id - b.id);
        const where = args.where;
        if (where) {
          found = found.filter(
            (row) => row.name.toLowerCase() === where.name.toLowerCase(),
          );
        }
        const start = args.skip ?? 0;
        return found
          .slice(start, args.take === undefined ? undefined : start + args.take)
          .map((row) => ({ ...row }));
      },
    ),
    create: vi.fn(async ({ data }: { data: Omit<NameStatusRow, "id"> }) => {
      const row = { id: nextId++, ...data };
      rows.push(row);
      return { id: row.id };
    }),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Omit<NameStatusRow, "id">;
      }) => {
        const row = rows.find((r) => r.id === where.id);
        if (!row) throw prismaError("P2025");
        Object.assign(row, data);
        return { id: row.id };
      },
    ),
    deleteMany: vi.fn(
      async ({ where }: { where: { id: number | { in: number[] } } }) => {
        const ids = typeof where.id === "number" ? [where.id] : where.id.in;
        const before = rows.length;
        rows = rows.filter((row) => !ids.includes(row.id));
        return { count: before - rows.length };
      },
    ),
  };
  return table;
}

function resourceWith(table: ReturnType<typeof fakeTable>) {
  return { table, nouns: NOUNS, path: PATH };
}

const ONE: NameStatusRow = { id: 1, name: "One", status: "ACTIVE" };
const TWO: NameStatusRow = { id: 2, name: "Two", status: "INACTIVE" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createNameStatus", () => {
  it("saves the normalized name and refreshes the list", async () => {
    const table = fakeTable([ONE]);
    const result = await crud.createNameStatus(resourceWith(table), {
      name: "  ZZ   Test A ",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 2 } });
    expect(table.rows()).toContainEqual({
      id: 2,
      name: "ZZ Test A",
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("refuses an empty name before touching the table", async () => {
    const table = fakeTable();
    const result = await crud.createNameStatus(resourceWith(table), {
      name: "   ",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: "Name is required" },
    });
    expect(table.findMany).not.toHaveBeenCalled();
    expect(table.create).not.toHaveBeenCalled();
  });

  it("refuses a duplicate name in another case or spacing", async () => {
    const table = fakeTable([ONE]);
    for (const name of ["one", "ONE", "  One  "]) {
      const result = await crud.createNameStatus(resourceWith(table), {
        name,
        status: "ACTIVE",
      });
      expect(result).toMatchObject({
        ok: false,
        fieldErrors: { name: "A class with this name already exists" },
      });
    }
    expect(table.create).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reports the unique index's refusal as a duplicate (two admins at once)", async () => {
    const table = fakeTable();
    table.create.mockRejectedValueOnce(prismaError("P2002"));
    const result = await crud.createNameStatus(resourceWith(table), {
      name: "Three",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: "A class with this name already exists" },
    });
    expect(logActionError).not.toHaveBeenCalled();
  });

  it("hides any other database error behind a plain message", async () => {
    const table = fakeTable();
    table.create.mockRejectedValueOnce(new Error("connect ECONNREFUSED"));
    const result = await crud.createNameStatus(resourceWith(table), {
      name: "Three",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "We couldn't save the class. Please try again.",
    });
    expect(logActionError).toHaveBeenCalledOnce();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateNameStatus", () => {
  it("saves a new name and status", async () => {
    const table = fakeTable([ONE, TWO]);
    const result = await crud.updateNameStatus(resourceWith(table), 1, {
      name: "First",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(table.rows()[0]).toEqual({
      id: 1,
      name: "First",
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("lets a record keep its name or change only its case", async () => {
    const table = fakeTable([ONE, TWO]);
    for (const name of ["One", "ONE"]) {
      const result = await crud.updateNameStatus(resourceWith(table), 1, {
        name,
        status: "ACTIVE",
      });
      expect(result.ok).toBe(true);
    }
  });

  it("refuses another record's name", async () => {
    const table = fakeTable([ONE, TWO]);
    const result = await crud.updateNameStatus(resourceWith(table), 1, {
      name: "two",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: "A class with this name already exists" },
    });
    expect(table.update).not.toHaveBeenCalled();
  });

  it("says so when the record was deleted meanwhile, and refreshes", async () => {
    const table = fakeTable([ONE]);
    const result = await crud.updateNameStatus(resourceWith(table), 99, {
      name: "Gone",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "This class no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("refuses an id that is not a record id", async () => {
    const table = fakeTable([ONE]);
    for (const id of ["1", 0, -3, 1.5, null]) {
      const result = await crud.updateNameStatus(resourceWith(table), id, {
        name: "One",
        status: "ACTIVE",
      });
      expect(result.ok).toBe(false);
    }
    expect(table.update).not.toHaveBeenCalled();
  });
});

describe("deleteNameStatus", () => {
  it("deletes the record and refreshes the list", async () => {
    const table = fakeTable([ONE, TWO]);
    const result = await crud.deleteNameStatus(resourceWith(table), 2);
    expect(result).toEqual({ ok: true });
    expect(table.rows()).toEqual([ONE]);
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("says so when the record is already gone", async () => {
    const table = fakeTable([ONE]);
    const result = await crud.deleteNameStatus(resourceWith(table), 2);
    expect(result).toEqual({
      ok: false,
      error: "This class no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });
});

describe("deleteManyNameStatus", () => {
  it("deletes every ticked record and counts them", async () => {
    const three = { id: 3, name: "Three", status: "ACTIVE" } as const;
    const table = fakeTable([ONE, TWO, three]);
    const result = await crud.deleteManyNameStatus(resourceWith(table), [1, 3]);
    expect(result).toEqual({ ok: true, data: { count: 2 } });
    expect(table.rows()).toEqual([TWO]);
  });

  it("counts only the records still there", async () => {
    const table = fakeTable([ONE, TWO]);
    const result = await crud.deleteManyNameStatus(resourceWith(table), [2, 7]);
    expect(result).toEqual({ ok: true, data: { count: 1 } });
  });

  it("says so when all of them are gone", async () => {
    const table = fakeTable();
    expect(
      await crud.deleteManyNameStatus(resourceWith(table), [5, 6]),
    ).toEqual({
      ok: false,
      error: "These classes no longer exist",
      code: "NOT_FOUND",
    });
    expect(await crud.deleteManyNameStatus(resourceWith(table), [5])).toEqual({
      ok: false,
      error: "This class no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("refuses a list that is not record ids", async () => {
    const table = fakeTable([ONE]);
    for (const ids of [[], "1", [1, "2"], null]) {
      const result = await crud.deleteManyNameStatus(resourceWith(table), ids);
      expect(result.ok).toBe(false);
    }
    expect(table.deleteMany).not.toHaveBeenCalled();
  });
});

describe("listNameStatus", () => {
  const many = Array.from({ length: 23 }, (_, i) => ({
    id: i + 1,
    name: `Class ${i + 1}`,
    status: "ACTIVE" as const,
  }));

  it("returns one page, oldest first", async () => {
    const table = fakeTable(many);
    const list = await crud.listNameStatus(resourceWith(table), {
      page: "2",
    });
    expect(list).toMatchObject({
      total: 23,
      page: 2,
      perPage: 10,
      pageCount: 3,
    });
    expect(list.rows.map((row) => row.id)).toEqual([
      11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
  });

  it("goes to the last page when asked for one past the end", async () => {
    const table = fakeTable(many);
    await expect(
      crud.listNameStatus(resourceWith(table), { page: "9", perPage: "10" }),
    ).rejects.toThrow(`redirect:${PATH}?page=3`);
    await expect(
      crud.listNameStatus(resourceWith(table), { page: "2", perPage: "25" }),
    ).rejects.toThrow(`redirect:${PATH}?perPage=25`);
  });

  it("shows page 1 of an empty table", async () => {
    const list = await crud.listNameStatus(resourceWith(fakeTable()), {});
    expect(list).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1 });
  });
});

describe("deleting a record that is in use (BR-G3)", () => {
  const IN_USE = {
    one: "This class is used in Class Setup and can't be deleted.",
    many: "Some selected classes are used in Class Setup. Nothing was deleted.",
  };
  function usedBy(ids: number[]) {
    return {
      ...IN_USE,
      find: vi.fn(async (asked: number[]) =>
        asked.filter((id) => ids.includes(id)),
      ),
    };
  }

  it("refuses with the message that says what uses it", async () => {
    const table = fakeTable([ONE, TWO]);
    const resource = { ...resourceWith(table), inUse: usedBy([1]) };
    expect(await crud.deleteNameStatus(resource, 1)).toEqual({
      ok: false,
      error: IN_USE.one,
      code: "IN_USE",
    });
    expect(table.deleteMany).not.toHaveBeenCalled();
    expect(table.rows()).toEqual([ONE, TWO]);
  });

  it("deletes none of the ticked records if one is in use", async () => {
    const table = fakeTable([ONE, TWO]);
    const resource = { ...resourceWith(table), inUse: usedBy([2]) };
    expect(await crud.deleteManyNameStatus(resource, [1, 2])).toEqual({
      ok: false,
      error: IN_USE.many,
      code: "IN_USE",
    });
    expect(table.rows()).toEqual([ONE, TWO]);
  });

  it("deletes a record nothing uses", async () => {
    const table = fakeTable([ONE, TWO]);
    const resource = { ...resourceWith(table), inUse: usedBy([2]) };
    expect(await crud.deleteNameStatus(resource, 1)).toEqual({ ok: true });
    expect(table.rows()).toEqual([TWO]);
  });

  it("says the same when the foreign key refuses (used meanwhile)", async () => {
    const table = fakeTable([ONE, TWO]);
    table.deleteMany.mockRejectedValue(prismaError("P2003"));
    const resource = { ...resourceWith(table), inUse: usedBy([]) };
    expect(await crud.deleteNameStatus(resource, 1)).toMatchObject({
      error: IN_USE.one,
      code: "IN_USE",
    });
    expect(await crud.deleteManyNameStatus(resource, [1, 2])).toMatchObject({
      error: IN_USE.many,
      code: "IN_USE",
    });
    expect(logActionError).not.toHaveBeenCalled();
  });

  describe("with several checks, in order", () => {
    const STUDENTS = {
      one: "This class has students and can't be deleted.",
      many: "Some selected classes have students. Nothing was deleted.",
    };
    function studentsIn(ids: number[]) {
      return {
        ...STUDENTS,
        find: vi.fn(async (asked: number[]) =>
          asked.filter((id) => ids.includes(id)),
        ),
      };
    }

    it("gives the first check's message that finds the record in use", async () => {
      const table = fakeTable([ONE, TWO]);
      const both = {
        ...resourceWith(table),
        inUse: [studentsIn([1]), usedBy([1, 2])],
      };
      expect(await crud.deleteNameStatus(both, 1)).toMatchObject({
        error: STUDENTS.one,
        code: "IN_USE",
      });
      expect(await crud.deleteNameStatus(both, 2)).toMatchObject({
        error: IN_USE.one,
        code: "IN_USE",
      });
      expect(await crud.deleteManyNameStatus(both, [1, 2])).toMatchObject({
        error: STUDENTS.many,
      });
      expect(table.rows()).toEqual([ONE, TWO]);
    });

    it("deletes when no check finds it", async () => {
      const table = fakeTable([ONE, TWO]);
      const resource = {
        ...resourceWith(table),
        inUse: [studentsIn([2]), usedBy([2])],
      };
      expect(await crud.deleteNameStatus(resource, 1)).toEqual({ ok: true });
    });

    it("checks again to say why the foreign key refused", async () => {
      const table = fakeTable([ONE, TWO]);
      table.deleteMany.mockRejectedValue(prismaError("P2003"));
      // Nothing used it at the first check; Class Setup does by the second.
      const setup = usedBy([]);
      setup.find.mockResolvedValueOnce([]).mockResolvedValueOnce([1]);
      const resource = {
        ...resourceWith(table),
        inUse: [studentsIn([]), setup],
      };
      expect(await crud.deleteNameStatus(resource, 1)).toMatchObject({
        error: IN_USE.one,
        code: "IN_USE",
      });
    });

    it("falls back to the first check's message", async () => {
      const table = fakeTable([ONE]);
      table.deleteMany.mockRejectedValue(prismaError("P2003"));
      const resource = {
        ...resourceWith(table),
        inUse: [studentsIn([]), usedBy([])],
      };
      expect(await crud.deleteNameStatus(resource, 1)).toMatchObject({
        error: STUDENTS.one,
        code: "IN_USE",
      });
    });
  });
});
