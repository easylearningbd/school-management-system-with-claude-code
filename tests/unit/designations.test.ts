// A-50 Designation: its messages, and its server actions and queries against
// an in-memory designation table that compares names ignoring case, as the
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

const designation = {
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
// The designations staff have (staff.designation_id, A-48), by id.
const staffDesignations = vi.hoisted(() => ({ ids: [] as number[] }));
const staff = {
  findMany: vi.fn(
    async (args: { where: { designationId: { in: number[] } } }) =>
      staffDesignations.ids
        .filter((id) => args.where.designationId.in.includes(id))
        .map((designationId) => ({ designationId })),
  ),
};
vi.mock("@/lib/db", () => ({ prisma: { designation, staff } }));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const { nameStatusMessages } = await import("@/lib/name-status");
const { DESIGNATION_NOUNS, STAFF_PATH } =
  await import("@/features/staff/entities");
const actions = await import("@/features/staff/designations/actions");
const { listDesignations } =
  await import("@/features/staff/designations/queries");

const m = nameStatusMessages(DESIGNATION_NOUNS);
const PATH = "/admin/staff/designations";
const CHECK = "Check the highlighted fields.";

function seed(...records: Omit<NameStatusRow, "id">[]): void {
  rows = records.map((record, index) => ({ id: index + 1, ...record }));
  nextId = rows.length + 1;
}

beforeEach(() => {
  vi.clearAllMocks();
  failNextCreate = null;
  staffDesignations.ids = [];
  seed(
    { name: "Principal", status: "ACTIVE" },
    { name: "Assistant Professor", status: "INACTIVE" },
  );
});

describe("Designation words", () => {
  it("uses the design's titles and the brief's messages", () => {
    expect(STAFF_PATH.designations).toBe(PATH);
    expect(m).toMatchObject({
      addTitle: "Add Designation",
      editTitle: "Edit Designation",
      duplicate: "A designation with this name already exists",
      created: "Designation created successfully",
      updated: "Designation updated successfully",
      deleted: "Designation deleted successfully",
      notFound: "This designation no longer exists",
      confirmDelete: "Delete this designation?",
      cannotUndo: "This cannot be undone.",
    });
  });
});

describe("createDesignation", () => {
  it.each([
    "principal",
    "Principal ",
    "PRINCIPAL",
    "  pRiNcIpAl  ",
    "Principal\t",
  ])("refuses %j while “Principal” exists, and saves nothing", async (name) => {
    const result = await actions.createDesignation({ name, status: "ACTIVE" });
    expect(result).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: { name: "A designation with this name already exists" },
    });
    expect(designation.create).not.toHaveBeenCalled();
    expect(rows).toHaveLength(2);
  });

  it("refuses a name that differs only in its spacing", async () => {
    const result = await actions.createDesignation({
      name: " assistant   professor ",
      status: "ACTIVE",
    });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { name: m.duplicate },
    });
    expect(designation.create).not.toHaveBeenCalled();
  });

  it("saves the name trimmed, with single spaces, and refreshes the list", async () => {
    const result = await actions.createDesignation({
      name: "  ZZ   Test \t Designation  ",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 3 } });
    expect(rows.at(-1)).toEqual({
      id: 3,
      name: "ZZ Test Designation",
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("accepts 100 characters and refuses 101, empty and a missing status", async () => {
    const hundred = "x".repeat(100);
    expect(
      await actions.createDesignation({ name: hundred, status: "ACTIVE" }),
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
      [{ name: "Teacher" }, "status", "Status is required"],
      [{ name: "Teacher", status: "" }, "status", "Status is required"],
      [{ name: "Teacher", status: "RETIRED" }, "status", "Status is required"],
    ] as const) {
      const result = await actions.createDesignation(input);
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
    const result = await actions.createDesignation({
      name: "Laboratory Technician",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: { name: m.duplicate },
    });
  });
});

describe("updateDesignation", () => {
  it("changes the same record and never adds one", async () => {
    const result = await actions.updateDesignation(1, {
      name: "Vice Principal",
      status: "INACTIVE",
    });
    expect(result).toEqual({ ok: true, data: { id: 1 } });
    expect(rows).toEqual([
      { id: 1, name: "Vice Principal", status: "INACTIVE" },
      { id: 2, name: "Assistant Professor", status: "INACTIVE" },
    ]);
    expect(designation.create).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("lets a record keep its own name, or change only its case", async () => {
    expect(
      await actions.updateDesignation(1, {
        name: "Principal",
        status: "INACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(
      await actions.updateDesignation(1, {
        name: " PRINCIPAL ",
        status: "ACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(rows[0]).toEqual({ id: 1, name: "PRINCIPAL", status: "ACTIVE" });
  });

  it.each(["assistant professor", "  ASSISTANT   Professor "])(
    "refuses another record's name, %j",
    async (name) => {
      const result = await actions.updateDesignation(1, {
        name,
        status: "ACTIVE",
      });
      expect(result).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { name: m.duplicate },
      });
      expect(rows[0]).toEqual({ id: 1, name: "Principal", status: "ACTIVE" });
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
      [{ name: "Principal", status: "" }, "status", "Status is required"],
    ] as const) {
      expect(await actions.updateDesignation(1, input)).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { [field]: message },
      });
    }
    expect(designation.update).not.toHaveBeenCalled();
  });

  it("says the record is gone when another tab deleted it", async () => {
    const result = await actions.updateDesignation(99, {
      name: "Anything",
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: "This designation no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });
});

describe("deleteDesignation", () => {
  it("really deletes a record no staff member has", async () => {
    staffDesignations.ids = [1];
    expect(await actions.deleteDesignation(2)).toEqual({ ok: true });
    expect(rows.map((row) => row.name)).toEqual(["Principal"]);
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("refuses a designation that staff have (BR-G3), and deletes nothing", async () => {
    staffDesignations.ids = [2];
    expect(await actions.deleteDesignation(2)).toEqual({
      ok: false,
      error: "This designation is assigned to staff and can't be deleted.",
      code: "IN_USE",
    });
    expect(designation.deleteMany).not.toHaveBeenCalled();
    expect(rows).toHaveLength(2);
  });

  it("gives the same message when the foreign key refuses (P2003)", async () => {
    designation.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    staff.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ designationId: 2 }]);
    expect(await actions.deleteDesignation(2)).toEqual({
      ok: false,
      error: "This designation is assigned to staff and can't be deleted.",
      code: "IN_USE",
    });
  });

  it("says the record is gone when it was deleted already", async () => {
    expect(await actions.deleteDesignation(2)).toEqual({ ok: true });
    expect(await actions.deleteDesignation(2)).toEqual({
      ok: false,
      error: "This designation no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("has no bulk delete: the design has no row checkboxes", () => {
    expect(Object.keys(actions).sort()).toEqual([
      "createDesignation",
      "deleteDesignation",
      "updateDesignation",
    ]);
  });
});

describe("listDesignations", () => {
  it("lists the rows oldest first, 10 a page, as the other name + status pages", async () => {
    seed(
      ...Array.from({ length: 12 }, (_, i) => ({
        name: `Designation ${i + 1}`,
        status: "ACTIVE" as const,
      })),
    );
    const page2 = await listDesignations({ page: "2" });
    expect(page2.rows.map((row) => row.name)).toEqual([
      "Designation 11",
      "Designation 12",
    ]);
    expect(designation.findMany).toHaveBeenLastCalledWith({
      select: { id: true, name: true, status: true },
      orderBy: { id: "asc" },
      skip: 10,
      take: 10,
    });
  });
});
