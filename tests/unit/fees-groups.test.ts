// A-43 Fees Group (PRD §4.3 Finance ▸ Fees, BR-G1, BR-G3, BR-F6): the
// form's schema, the page's words, and the actions' checks against a mocked
// database: a duplicate name in another case or spacing, the Online
// Admission Fees flag saved as ticked, and the delete. No database is used.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEES_GROUP_NOUNS } from "@/features/fees/entities";
import { FEES_GROUP_MESSAGES } from "@/features/fees/groups/rules";
import {
  feesGroupSchema,
  type FeesGroupInput,
} from "@/features/fees/groups/schemas";
import { Prisma } from "@/generated/prisma/client";
import { nameStatusMessages } from "@/lib/name-status";
import { BASE_FEES_GROUPS } from "../../prisma/seed-fees";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));

const db = vi.hoisted(() => ({
  feesGroup: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  // BR-G3: the fees masters and fees assigns that use a group.
  feesMaster: { findMany: vi.fn() },
  feesAssign: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const actions = await import("@/features/fees/groups/actions");

const DUPLICATE = "A fees group with this name already exists";

function form(overrides: Partial<FeesGroupInput> = {}): FeesGroupInput {
  return {
    name: "ZZ Test Group",
    status: "ACTIVE",
    description: "",
    isOnlineAdmissionFee: false,
    ...overrides,
  };
}

function errorsOf(input: FeesGroupInput): Record<string, string> {
  const result = feesGroupSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [
      String(issue.path[0] ?? "form"),
      issue.message,
    ]),
  );
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  db.feesGroup.findMany.mockResolvedValue([]);
  db.feesGroup.create.mockResolvedValue({ id: 1 });
  db.feesGroup.update.mockResolvedValue({ id: 1 });
  db.feesGroup.deleteMany.mockResolvedValue({ count: 1 });
  db.feesMaster.findMany.mockResolvedValue([]);
  db.feesAssign.findMany.mockResolvedValue([]);
});

describe("feesGroupSchema", () => {
  it("requires a name of at most 100 characters and a status (BR-G1)", () => {
    expect(errorsOf(form({ name: "   " }))).toEqual({
      name: "Name is required",
    });
    expect(errorsOf(form({ name: "x".repeat(100) }))).toEqual({});
    expect(errorsOf(form({ name: "x".repeat(101) }))).toEqual({
      name: "Name must be 100 characters or less",
    });
    expect(errorsOf(form({ status: "" as "ACTIVE" }))).toEqual({
      status: "Status is required",
    });
  });

  it("saves the name trimmed, with inner spaces collapsed", () => {
    expect(
      feesGroupSchema.parse(form({ name: "  ZZ   Test  Group " })),
    ).toEqual({
      name: "ZZ Test Group",
      status: "ACTIVE",
      description: null,
      isOnlineAdmissionFee: false,
    });
  });

  it("makes the description optional: blank saves NULL, text is trimmed", () => {
    expect(
      feesGroupSchema.parse(form({ description: "   " })).description,
    ).toBe(null);
    expect(feesGroupSchema.parse(form({ description: null })).description).toBe(
      null,
    );
    expect(
      feesGroupSchema.parse(form({ description: "  Paid each month  " }))
        .description,
    ).toBe("Paid each month");
  });

  it("takes a 500-character description, not 501", () => {
    expect(errorsOf(form({ description: "x".repeat(500) }))).toEqual({});
    expect(errorsOf(form({ description: "x".repeat(501) }))).toEqual({
      description: "Description must be 500 characters or less",
    });
    // Spaces around the text don't count.
    expect(errorsOf(form({ description: ` ${"x".repeat(500)} ` }))).toEqual({});
  });

  it("keeps the Online Admission Fees tick, and needs a yes or no", () => {
    expect(
      feesGroupSchema.parse(form({ isOnlineAdmissionFee: true }))
        .isOnlineAdmissionFee,
    ).toBe(true);
    expect(
      feesGroupSchema.safeParse({ ...form(), isOnlineAdmissionFee: "yes" })
        .success,
    ).toBe(false);
  });

  it("accepts every seeded group as it is", () => {
    for (const group of BASE_FEES_GROUPS) {
      expect(
        feesGroupSchema.parse({ ...group, status: "ACTIVE" }),
      ).toMatchObject(group);
    }
  });
});

describe("the Fees Group page's words", () => {
  const m = nameStatusMessages(FEES_GROUP_NOUNS);

  it("titles the cards and words the toasts as designed", () => {
    expect([m.addTitle, m.editTitle]).toEqual([
      "Add Fees Group",
      "Edit Fees Group",
    ]);
    expect([m.created, m.updated, m.deleted]).toEqual([
      "Fees group created successfully",
      "Fees group updated successfully",
      "Fees group deleted successfully",
    ]);
    expect(m.duplicate).toBe(DUPLICATE);
  });

  it("has the in-use message ready for Fees Master", () => {
    expect(FEES_GROUP_MESSAGES.inUse).toBe(
      "This fees group is used by fees masters and can't be deleted.",
    );
  });
});

describe("createFeesGroup and updateFeesGroup", () => {
  it("saves the parsed values, Online Admission Fees included", async () => {
    expect(
      await actions.createFeesGroup(
        form({ isOnlineAdmissionFee: true, description: " Paid once " }),
      ),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(db.feesGroup.create).toHaveBeenCalledWith({
      data: {
        name: "ZZ Test Group",
        status: "ACTIVE",
        description: "Paid once",
        isOnlineAdmissionFee: true,
      },
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/fees/groups");
  });

  it("updates the group, the flag can be cleared", async () => {
    expect(
      await actions.updateFeesGroup(
        4,
        form({ status: "INACTIVE", isOnlineAdmissionFee: false }),
      ),
    ).toEqual({ ok: true, data: { id: 4 } });
    expect(db.feesGroup.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: {
        name: "ZZ Test Group",
        status: "INACTIVE",
        description: null,
        isOnlineAdmissionFee: false,
      },
      select: { id: true },
    });
  });

  it("names every field the schema refuses, and writes nothing", async () => {
    expect(await actions.createFeesGroup(form({ name: "" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: "Name is required" },
    });
    expect(db.feesGroup.create).not.toHaveBeenCalled();
  });

  it("refuses a name already used, in another case or spacing", async () => {
    db.feesGroup.findMany.mockResolvedValue([{ id: 2, name: "zz test group" }]);
    expect(
      await actions.createFeesGroup(form({ name: "ZZ  Test GROUP" })),
    ).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: DUPLICATE },
    });
    expect(await actions.updateFeesGroup(5, form())).toMatchObject({
      ok: false,
      fieldErrors: { name: DUPLICATE },
    });
    expect(db.feesGroup.create).not.toHaveBeenCalled();
    expect(db.feesGroup.update).not.toHaveBeenCalled();
  });

  it("lets a group keep its own name, in another case", async () => {
    db.feesGroup.findMany.mockResolvedValue([{ id: 2, name: "zz test group" }]);
    expect(await actions.updateFeesGroup(2, form())).toEqual({
      ok: true,
      data: { id: 2 },
    });
  });

  it("names the field when the unique index refuses, and says when the group is gone", async () => {
    db.feesGroup.create.mockRejectedValueOnce(prismaError("P2002"));
    expect(await actions.createFeesGroup(form())).toMatchObject({
      ok: false,
      fieldErrors: { name: DUPLICATE },
    });
    db.feesGroup.update.mockRejectedValueOnce(prismaError("P2025"));
    expect(await actions.updateFeesGroup(1, form())).toEqual({
      ok: false,
      error: "This fees group no longer exists",
      code: "NOT_FOUND",
    });
  });

  it("refuses an id no row can have", async () => {
    expect(await actions.updateFeesGroup("1", form())).toMatchObject({
      ok: false,
    });
    expect(await actions.updateFeesGroup(0, form())).toMatchObject({
      ok: false,
    });
    expect(db.feesGroup.update).not.toHaveBeenCalled();
  });
});

describe("deleteFeesGroup", () => {
  it("deletes the group and refreshes the list", async () => {
    expect(await actions.deleteFeesGroup(3)).toEqual({ ok: true });
    expect(db.feesGroup.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [3] } },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/fees/groups");
  });

  it("says when the group is already gone", async () => {
    db.feesGroup.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await actions.deleteFeesGroup(3)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("refuses an id no row can have", async () => {
    expect(await actions.deleteFeesGroup("3")).toMatchObject({ ok: false });
    expect(db.feesGroup.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a group a fees master uses, in any session (BR-G3)", async () => {
    db.feesMaster.findMany.mockResolvedValueOnce([{ feesGroupId: 3 }]);
    expect(await actions.deleteFeesGroup(3)).toEqual({
      ok: false,
      error: "This fees group is used by fees masters and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.feesMaster.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { feesGroupId: { in: [3] } } }),
    );
    expect(db.feesGroup.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a group a fees assign uses, after the fees masters' check (BR-G3)", async () => {
    db.feesAssign.findMany.mockResolvedValueOnce([{ feesGroupId: 3 }]);
    expect(await actions.deleteFeesGroup(3)).toEqual({
      ok: false,
      error: "This fees group has fees assigned and can't be deleted.",
      code: "IN_USE",
    });
    expect(db.feesAssign.findMany).toHaveBeenCalledWith({
      where: { feesGroupId: { in: [3] } },
      select: { feesGroupId: true },
      distinct: ["feesGroupId"],
    });
    expect(db.feesGroup.deleteMany).not.toHaveBeenCalled();
  });

  it("gives the same message when the foreign key refuses", async () => {
    db.feesGroup.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    db.feesMaster.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ feesGroupId: 3 }]);
    expect(await actions.deleteFeesGroup(3)).toMatchObject({
      ok: false,
      error: FEES_GROUP_MESSAGES.inUse,
      code: "IN_USE",
    });
  });
});
