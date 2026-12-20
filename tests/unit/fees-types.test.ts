// A-44 Fees Type (PRD §4.3 Finance ▸ Fees, BR-G1, BR-G3): the form's schema
// (the optional Code: trimmed, upper case, letters, numbers and hyphens, at
// most 20, blank = NULL) and the actions' checks against a mocked database:
// a name or code another type has, in another case, both named at once; any
// number of types with no code; the unique index that has the last word;
// the delete. No database is used (tests/integration/fees.test.ts runs the
// indexes on school_test).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEES_TYPE_NOUNS } from "@/features/fees/entities";
import {
  checkFeesTypeCode,
  FEES_TYPE_MESSAGES as M,
} from "@/features/fees/types/rules";
import {
  feesTypeSchema,
  type FeesTypeInput,
} from "@/features/fees/types/schemas";
import { Prisma } from "@/generated/prisma/client";
import { nameStatusMessages } from "@/lib/name-status";
import { BASE_FEES_TYPES } from "../../prisma/seed-fees";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));

type Saved = { id: number; name: string; code: string | null };

const db = vi.hoisted(() => ({
  feesType: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  // BR-G3: the fees masters that use a type.
  feesMaster: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const actions = await import("@/features/fees/types/actions");

const DUPLICATE_NAME = "A fees type with this name already exists";
const DUPLICATE_CODE = "A fees type with this code already exists";

/** The saved types the duplicate checks find (the columns ignore case). */
let saved: Saved[] = [];

function form(overrides: Partial<FeesTypeInput> = {}): FeesTypeInput {
  return {
    name: "ZZ Test Type",
    code: "",
    description: "",
    status: "ACTIVE",
    ...overrides,
  };
}

function errorsOf(input: FeesTypeInput): Record<string, string> {
  const result = feesTypeSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [
      String(issue.path[0] ?? "form"),
      issue.message,
    ]),
  );
}

function prismaError(code: string, index?: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
    meta: index === undefined ? undefined : { target: index },
  });
}

const same = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

beforeEach(() => {
  vi.clearAllMocks();
  saved = [];
  db.feesMaster.findMany.mockResolvedValue([]);
  db.feesType.findMany.mockImplementation(
    async ({ where }: { where: { name?: string; code?: string } }) =>
      saved.filter((type) =>
        where.name !== undefined
          ? same(type.name, where.name)
          : same(type.code, where.code ?? null),
      ),
  );
  db.feesType.create.mockResolvedValue({ id: 1 });
  db.feesType.update.mockResolvedValue({ id: 1 });
  db.feesType.deleteMany.mockResolvedValue({ count: 1 });
});

describe("the Code (checkFeesTypeCode and the schema)", () => {
  it('saves " zz-1 " as "ZZ-1"', () => {
    expect(checkFeesTypeCode(" zz-1 ")).toEqual({ ok: true, code: "ZZ-1" });
    expect(feesTypeSchema.parse(form({ code: " zz-1 " })).code).toBe("ZZ-1");
  });

  it("saves no code as NULL: blank, spaces or left out", () => {
    for (const code of ["", "   ", null, undefined]) {
      expect(feesTypeSchema.parse(form({ code })).code).toBe(null);
    }
  });

  it("takes letters, numbers and hyphens only", () => {
    for (const code of ["zz 1", "ZZ_1", "ZZ/1", "ZZ.1", "ÉCOLE"]) {
      expect(errorsOf(form({ code }))).toEqual({ code: M.codeChars });
    }
    expect(M.codeChars).toBe("Code can only use letters, numbers and hyphens");
    expect(feesTypeSchema.parse(form({ code: "tui-jan" })).code).toBe(
      "TUI-JAN",
    );
  });

  it("takes 20 characters, not 21", () => {
    expect(errorsOf(form({ code: "A".repeat(20) }))).toEqual({});
    expect(errorsOf(form({ code: "A".repeat(21) }))).toEqual({
      code: "Code must be 20 characters or less",
    });
    // Spaces around it don't count.
    expect(errorsOf(form({ code: ` ${"A".repeat(20)} ` }))).toEqual({});
  });
});

describe("feesTypeSchema", () => {
  it("requires a name of at most 100 characters and a status (BR-G1)", () => {
    expect(errorsOf(form({ name: "" }))).toEqual({ name: "Name is required" });
    expect(errorsOf(form({ name: "x".repeat(101) }))).toEqual({
      name: "Name must be 100 characters or less",
    });
    expect(errorsOf(form({ status: "" as "ACTIVE" }))).toEqual({
      status: "Status is required",
    });
  });

  it("trims the name and the description; a 501-character description is refused", () => {
    expect(
      feesTypeSchema.parse(
        form({ name: "  ZZ  Test Type ", description: "  Paid once " }),
      ),
    ).toEqual({
      name: "ZZ Test Type",
      code: null,
      description: "Paid once",
      status: "ACTIVE",
    });
    expect(errorsOf(form({ description: "x".repeat(501) }))).toEqual({
      description: "Description must be 500 characters or less",
    });
  });

  it("accepts every seeded type exactly as it is", () => {
    for (const type of BASE_FEES_TYPES) {
      expect(feesTypeSchema.parse({ ...type, status: "ACTIVE" })).toEqual({
        ...type,
        status: "ACTIVE",
      });
    }
  });
});

describe("the Fees Type page's words", () => {
  it("titles the cards and words the toasts as designed", () => {
    const m = nameStatusMessages(FEES_TYPE_NOUNS);
    expect([m.addTitle, m.editTitle, m.duplicate]).toEqual([
      "Add Fees Type",
      "Edit Fees Type",
      DUPLICATE_NAME,
    ]);
    expect([m.created, m.updated, m.deleted]).toEqual([
      "Fees type created successfully",
      "Fees type updated successfully",
      "Fees type deleted successfully",
    ]);
    expect(M.duplicateCode).toBe(DUPLICATE_CODE);
    expect(M.inUse).toBe(
      "This fees type is used by fees masters and can't be deleted.",
    );
  });
});

describe("createFeesType and updateFeesType", () => {
  it("saves the code in upper case", async () => {
    expect(await actions.createFeesType(form({ code: " zz-1 " }))).toEqual({
      ok: true,
      data: { id: 1 },
    });
    expect(db.feesType.create).toHaveBeenCalledWith({
      data: {
        name: "ZZ Test Type",
        code: "ZZ-1",
        description: null,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/fees/types");
  });

  it("lets any number of types have no code", async () => {
    saved = [
      { id: 2, name: "ZZ Other", code: null },
      { id: 3, name: "ZZ Another", code: null },
    ];
    expect(await actions.createFeesType(form({ code: "" }))).toEqual({
      ok: true,
      data: { id: 1 },
    });
    // Only the name is looked up: there is no code to compare.
    expect(db.feesType.findMany).toHaveBeenCalledTimes(1);
    expect(db.feesType.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ code: null }),
      }),
    );
  });

  it("refuses a code another type has, in another case", async () => {
    saved = [{ id: 2, name: "ZZ Other", code: "ZZ-1" }];
    expect(await actions.createFeesType(form({ code: "zz-1" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { code: DUPLICATE_CODE },
    });
    expect(await actions.updateFeesType(5, form({ code: "zz-1" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { code: DUPLICATE_CODE },
    });
    expect(db.feesType.create).not.toHaveBeenCalled();
    expect(db.feesType.update).not.toHaveBeenCalled();
  });

  it("names a duplicate name and a duplicate code at once", async () => {
    saved = [
      { id: 2, name: "zz test type", code: null },
      { id: 3, name: "ZZ Other", code: "ZZ-1" },
    ];
    expect(
      await actions.createFeesType(
        form({ name: "ZZ TEST TYPE", code: "zz-1" }),
      ),
    ).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: DUPLICATE_NAME, code: DUPLICATE_CODE },
    });
  });

  it("lets a type keep its own name and code", async () => {
    saved = [{ id: 2, name: "zz test type", code: "ZZ-1" }];
    expect(await actions.updateFeesType(2, form({ code: "zz-1" }))).toEqual({
      ok: true,
      data: { id: 2 },
    });
    expect(db.feesType.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: {
        name: "ZZ Test Type",
        code: "ZZ-1",
        description: null,
        status: "ACTIVE",
      },
      select: { id: true },
    });
  });

  it("names the field whose unique index refused a save another one beat", async () => {
    db.feesType.create.mockRejectedValueOnce(
      prismaError("P2002", "fees_type_code_key"),
    );
    expect(await actions.createFeesType(form({ code: "ZZ-1" }))).toMatchObject({
      ok: false,
      fieldErrors: { code: DUPLICATE_CODE },
    });
    db.feesType.update.mockRejectedValueOnce(
      prismaError("P2002", "fees_type_name_key"),
    );
    expect(await actions.updateFeesType(1, form())).toMatchObject({
      ok: false,
      fieldErrors: { name: DUPLICATE_NAME },
    });
  });

  it("says when the type is gone, and refuses an id no row can have", async () => {
    db.feesType.update.mockRejectedValueOnce(prismaError("P2025"));
    expect(await actions.updateFeesType(1, form())).toEqual({
      ok: false,
      error: "This fees type no longer exists",
      code: "NOT_FOUND",
    });
    expect(await actions.updateFeesType("1", form())).toMatchObject({
      ok: false,
    });
    expect(db.feesType.update).toHaveBeenCalledTimes(1);
  });

  it("refuses what the schema refuses, and writes nothing", async () => {
    expect(await actions.createFeesType(form({ code: "zz 1" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { code: M.codeChars },
    });
    expect(db.feesType.findMany).not.toHaveBeenCalled();
    expect(db.feesType.create).not.toHaveBeenCalled();
  });
});

describe("deleteFeesType", () => {
  it("deletes the type and refreshes the list", async () => {
    expect(await actions.deleteFeesType(3)).toEqual({ ok: true });
    expect(db.feesType.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [3] } },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/fees/types");
  });

  it("says when the type is already gone", async () => {
    db.feesType.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await actions.deleteFeesType(3)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("refuses a type a fees master uses, in any session (BR-G3)", async () => {
    db.feesMaster.findMany.mockResolvedValueOnce([{ feesTypeId: 3 }]);
    expect(await actions.deleteFeesType(3)).toEqual({
      ok: false,
      error: "This fees type is used by fees masters and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.feesMaster.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { feesTypeId: { in: [3] } } }),
    );
    expect(db.feesType.deleteMany).not.toHaveBeenCalled();
  });

  it("gives the same message when the foreign key refuses", async () => {
    db.feesType.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    db.feesMaster.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ feesTypeId: 3 }]);
    expect(await actions.deleteFeesType(3)).toMatchObject({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
  });
});
