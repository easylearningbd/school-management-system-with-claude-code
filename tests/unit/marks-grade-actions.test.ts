// A-19/A-20 Marks Grade: the server actions and queries against an
// in-memory marks_grade table (names compare ignoring case, as the
// utf8mb4_unicode_ci column does). The seeded scale is A+ … F, all Active;
// test grades are created Inactive unless a test says otherwise.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import type { RecordStatusValue } from "@/lib/record";
import { BASE_MARKS_GRADES } from "../../prisma/seed-exam";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({ requireRole: vi.fn() }));

type Row = {
  id: number;
  name: string;
  point: string;
  percentFrom: number;
  percentUpto: number;
  remarks: string | null;
  status: RecordStatusValue;
};

let rows: Row[] = [];
let nextId = 1;

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

type Where = {
  name?: string | { contains: string };
  status?: RecordStatusValue;
};
function nameMatches(name: string, filter: Where["name"]): boolean {
  if (filter === undefined) return true;
  if (typeof filter === "string") {
    return name.toLowerCase() === filter.toLowerCase();
  }
  return name.toLowerCase().includes(filter.contains.toLowerCase());
}
const matches = (row: Row, where: Where = {}) =>
  nameMatches(row.name, where.name) &&
  (where.status === undefined || row.status === where.status);

function pick(row: Row, select: Record<string, true>) {
  return Object.fromEntries(
    Object.keys(select).map((key) => [
      key,
      key === "point" ? new Prisma.Decimal(row.point) : row[key as keyof Row],
    ]),
  );
}

const marksGrade = {
  count: vi.fn(
    async (args?: { where?: Where }) =>
      rows.filter((row) => matches(row, args?.where)).length,
  ),
  findMany: vi.fn(
    async (args: {
      where?: Where;
      select: Record<string, true>;
      skip?: number;
      take?: number;
    }) =>
      rows
        .filter((row) => matches(row, args.where))
        .map((row) => pick(row, args.select)),
  ),
  findUnique: vi.fn(
    async (args: { where: { id: number }; select: Record<string, true> }) => {
      const row = rows.find((r) => r.id === args.where.id);
      return row ? pick(row, args.select) : null;
    },
  ),
  create: vi.fn(async ({ data }: { data: Omit<Row, "id"> }) => {
    const row = { id: nextId++, ...data };
    rows.push(row);
    return { id: row.id };
  }),
  update: vi.fn(
    async (args: { where: { id: number }; data: Omit<Row, "id"> }) => {
      const row = rows.find((r) => r.id === args.where.id);
      if (!row) throw prismaError("P2025");
      Object.assign(row, args.data);
      return row;
    },
  ),
  deleteMany: vi.fn(async (args: { where: { id: { in: number[] } } }) => {
    const before = rows.length;
    rows = rows.filter((row) => !args.where.id.in.includes(row.id));
    return { count: before - rows.length };
  }),
};
const prisma = {
  marksGrade,
  // Runs the work at once; the options say which isolation level it asked.
  $transaction: vi.fn<
    (
      work: (tx: unknown) => Promise<unknown>,
      options?: unknown,
    ) => Promise<unknown>
  >(async (work): Promise<unknown> => work(prisma)),
};
vi.mock("@/lib/db", () => ({ prisma }));

const { revalidatePath } = await import("next/cache");
const { requireRole } = await import("@/lib/permissions");
const actions = await import("@/features/examination/marks-grades/actions");
const { getMarksGrade, listActiveBands, listMarksGrades } =
  await import("@/features/examination/marks-grades/queries");

const PATH = "/admin/examination/marks-grades";
const CHECK = "Check the highlighted fields.";
const ZZ1 = {
  name: "ZZ1",
  point: "4.25",
  percentFrom: "75",
  percentUpto: "85",
  remarks: "",
  status: "INACTIVE",
};

beforeEach(() => {
  vi.clearAllMocks();
  rows = BASE_MARKS_GRADES.map((grade, index) => ({
    id: index + 1,
    ...grade,
    remarks: grade.name,
    status: "ACTIVE",
  }));
  nextId = rows.length + 1;
});

describe("createMarksGrade", () => {
  it("saves an Inactive grade that overlaps the scale, and refreshes the list", async () => {
    expect(await actions.createMarksGrade(ZZ1)).toEqual({
      ok: true,
      data: { id: 8 },
    });
    expect(rows.at(-1)).toEqual({
      id: 8,
      name: "ZZ1",
      point: "4.25",
      percentFrom: 75,
      percentUpto: 85,
      remarks: null,
      status: "INACTIVE",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("checks and writes in one serializable transaction", async () => {
    await actions.createMarksGrade(ZZ1);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("refuses an Active grade that overlaps, naming every clash under Percent From", async () => {
    const result = await actions.createMarksGrade({
      ...ZZ1,
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: {
        percentFrom: "75–85 overlaps A (70–79) and A+ (80–100).",
      },
    });
    expect(marksGrade.create).not.toHaveBeenCalled();
  });

  it.each(["a+", " A+ ", "A+"])(
    "refuses the name %j while A+ exists",
    async (name) => {
      expect(await actions.createMarksGrade({ ...ZZ1, name })).toEqual({
        ok: false,
        error: CHECK,
        fieldErrors: { name: "A grade with this name already exists" },
      });
      expect(marksGrade.create).not.toHaveBeenCalled();
    },
  );

  it("sends the schema's messages for bad values and saves nothing", async () => {
    expect(
      await actions.createMarksGrade({
        ...ZZ1,
        point: "6",
        percentFrom: "7.5",
      }),
    ).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: {
        point: "Point must be between 0.00 and 5.00",
        percentFrom: "Percent From must be a whole number from 0 to 100",
      },
    });
    expect(
      await actions.createMarksGrade({
        ...ZZ1,
        percentFrom: "90",
        percentUpto: "80",
      }),
    ).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: {
        percentUpto:
          "Percent Upto must be greater than or equal to Percent From",
      },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("gives the unique index's refusal (P2002) as the duplicate message", async () => {
    prisma.$transaction.mockRejectedValueOnce(prismaError("P2002"));
    expect(await actions.createMarksGrade(ZZ1)).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: { name: "A grade with this name already exists" },
    });
  });

  it("asks to try again when another save won the race (P2034)", async () => {
    prisma.$transaction.mockRejectedValueOnce(prismaError("P2034"));
    expect(await actions.createMarksGrade(ZZ1)).toEqual({
      ok: false,
      error: "We couldn't save the marks grade. Please try again.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateMarksGrade", () => {
  it("lets a grade keep its own band and name, in another case too", async () => {
    expect(
      await actions.updateMarksGrade(2, {
        name: "a",
        point: "4.5",
        percentFrom: 70,
        percentUpto: 79,
        remarks: "Excellent",
        status: "ACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 2 } });
    expect(rows[1]).toMatchObject({
      name: "a",
      point: "4.50",
      remarks: "Excellent",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("refuses to make an overlapping Inactive grade Active, and keeps it as it was", async () => {
    await actions.createMarksGrade(ZZ1);
    const result = await actions.updateMarksGrade(8, {
      ...ZZ1,
      status: "ACTIVE",
    });
    expect(result).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: {
        percentFrom: "75–85 overlaps A (70–79) and A+ (80–100).",
      },
    });
    expect(rows.at(-1)?.status).toBe("INACTIVE");
  });

  it("lets a grade become Active once its band is free", async () => {
    await actions.updateMarksGrade(6, {
      name: "D",
      point: "1.00",
      percentFrom: 33,
      percentUpto: 39,
      remarks: "D",
      status: "INACTIVE",
    });
    await actions.createMarksGrade({
      ...ZZ1,
      percentFrom: "33",
      percentUpto: "39",
    });
    expect(
      await actions.updateMarksGrade(8, {
        ...ZZ1,
        percentFrom: 33,
        percentUpto: 39,
        status: "ACTIVE",
      }),
    ).toEqual({ ok: true, data: { id: 8 } });
  });

  it("refuses another grade's name", async () => {
    expect(
      await actions.updateMarksGrade(7, {
        name: "d",
        point: "0",
        percentFrom: 0,
        percentUpto: 32,
        status: "ACTIVE",
      }),
    ).toEqual({
      ok: false,
      error: CHECK,
      fieldErrors: { name: "A grade with this name already exists" },
    });
  });

  it("says the grade is gone when another tab deleted it (P2025)", async () => {
    expect(await actions.updateMarksGrade(99, ZZ1)).toEqual({
      ok: false,
      error: "This marks grade no longer exists",
      code: "NOT_FOUND",
    });
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
  });

  it("refuses an id that is not one", async () => {
    expect(await actions.updateMarksGrade("8", ZZ1)).toEqual({
      ok: false,
      error: "We couldn't save the marks grade. Please try again.",
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("deleteMarksGrade", () => {
  it("deletes the grade and refreshes the list", async () => {
    expect(await actions.deleteMarksGrade(1)).toEqual({ ok: true });
    expect(rows.map((row) => row.name)).not.toContain("A+");
    expect(revalidatePath).toHaveBeenCalledWith(PATH);
    expect(requireRole).toHaveBeenCalledWith("admin");
  });

  it("says the grade is gone when it was deleted already", async () => {
    await actions.deleteMarksGrade(1);
    expect(await actions.deleteMarksGrade(1)).toEqual({
      ok: false,
      error: "This marks grade no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("has no bulk delete", () => {
    expect(Object.keys(actions).sort()).toEqual([
      "createMarksGrade",
      "deleteMarksGrade",
      "updateMarksGrade",
    ]);
  });
});

describe("the Marks Grade queries", () => {
  it("lists the highest band first, then by id, 10 a page, the point as 5.00", async () => {
    const list = await listMarksGrades({});
    expect(marksGrade.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {},
        orderBy: [{ percentFrom: "desc" }, { id: "asc" }],
        skip: 0,
        take: 10,
      }),
    );
    expect(list.rows[0]).toMatchObject({ name: "A+", point: "5.00" });
    expect(list.rows.at(-1)).toMatchObject({ name: "F", point: "0.00" });
  });

  it("searches the names for ?q=, trimmed", async () => {
    await listMarksGrades({ q: "  A " });
    expect(marksGrade.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { name: { contains: "A" } } }),
    );
  });

  it("opens a grade for editing with its point as text, or null", async () => {
    expect(await getMarksGrade(4)).toEqual({
      id: 4,
      name: "B",
      point: "3.00",
      percentFrom: 50,
      percentUpto: 59,
      remarks: "B",
      status: "ACTIVE",
    });
    expect(await getMarksGrade(99)).toBeNull();
  });

  it("reads only the active bands for the coverage warning", async () => {
    rows = rows.map((row) =>
      row.name === "D" ? { ...row, status: "INACTIVE" } : row,
    );
    const bands = await listActiveBands();
    expect(bands.map((band) => band.name)).not.toContain("D");
    expect(bands).toHaveLength(6);
  });
});
