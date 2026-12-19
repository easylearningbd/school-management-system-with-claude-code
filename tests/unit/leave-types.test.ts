// A-40 Leave Type (PRD §4.3 Leave, BR-G1, BR-G3, OQ-22): the form's schema,
// the Short Desc column, and the actions' checks against a mocked database:
// a duplicate name in another case or spacing, every new type for students,
// and the delete guard (leave requests, or the foreign key, stop a delete).
// No database is used.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEAVE_ROLE_LABEL,
  LEAVE_TYPE_MESSAGES as M,
  shortDescription,
} from "@/features/leave/types/rules";
import {
  leaveTypeSchema,
  type LeaveTypeInput,
} from "@/features/leave/types/schemas";
import { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));

const db = vi.hoisted(() => ({
  leaveType: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  leaveRequest: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const actions = await import("@/features/leave/types/actions");

const DUPLICATE = "A leave type with this name already exists";

function form(overrides: Partial<LeaveTypeInput> = {}): LeaveTypeInput {
  return {
    name: "ZZ Sick Leave",
    status: "ACTIVE",
    description: "",
    ...overrides,
  };
}

function errorsOf(input: LeaveTypeInput): Record<string, string> {
  const result = leaveTypeSchema.safeParse(input);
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
  db.leaveType.findMany.mockResolvedValue([]);
  db.leaveType.create.mockResolvedValue({ id: 1 });
  db.leaveType.update.mockResolvedValue({ id: 1 });
  db.leaveType.deleteMany.mockResolvedValue({ count: 1 });
  db.leaveRequest.findMany.mockResolvedValue([]);
});

describe("leaveTypeSchema", () => {
  it("requires a name and a status, as every BR-G1 page", () => {
    expect(errorsOf(form({ name: "   " }))).toEqual({
      name: "Name is required",
    });
    expect(errorsOf(form({ name: "x".repeat(101) }))).toEqual({
      name: "Name must be 100 characters or less",
    });
    expect(errorsOf(form({ status: "" as "ACTIVE" }))).toHaveProperty("status");
  });

  it("saves the name trimmed, with inner spaces collapsed", () => {
    expect(
      leaveTypeSchema.parse(form({ name: "  ZZ   Sick  Leave " })),
    ).toEqual({ name: "ZZ Sick Leave", status: "ACTIVE", description: null });
  });

  it("makes the description optional: blank saves NULL, text is trimmed", () => {
    expect(
      leaveTypeSchema.parse(form({ description: "   " })).description,
    ).toBe(null);
    expect(leaveTypeSchema.parse(form({ description: null })).description).toBe(
      null,
    );
    expect(
      leaveTypeSchema.parse(form({ description: "  For a fever  " }))
        .description,
    ).toBe("For a fever");
  });

  it("takes a 500-character description, not 501", () => {
    expect(errorsOf(form({ description: "x".repeat(500) }))).toEqual({});
    expect(errorsOf(form({ description: "x".repeat(501) }))).toEqual({
      description: "Description must be 500 characters or less",
    });
    // Spaces around the text don't count.
    expect(errorsOf(form({ description: ` ${"x".repeat(500)} ` }))).toEqual({});
  });

  it("has no Role field: a role sent along is dropped (OQ-22)", () => {
    const sent = { ...form(), role: "TEACHER" };
    expect(leaveTypeSchema.parse(sent)).not.toHaveProperty("role");
  });
});

describe("the Leave Type table", () => {
  it("shows a description up to 60 characters whole", () => {
    expect(shortDescription("Student Sick Leave Type")).toBe(
      "Student Sick Leave Type",
    );
    expect(shortDescription("x".repeat(60))).toBe("x".repeat(60));
  });

  it("cuts a longer one to 60 characters with an ellipsis", () => {
    const cut = shortDescription(`${"word ".repeat(20)}end`);
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(cut.endsWith("…")).toBe(true);
    // No space left before the ellipsis.
    expect(cut).not.toMatch(/\s…$/);
  });

  it("writes N/A for no description, and the role as a word", () => {
    expect(shortDescription(null)).toBe("N/A");
    expect(LEAVE_ROLE_LABEL.STUDENT).toBe("Student");
  });
});

describe("createLeaveType and updateLeaveType", () => {
  it("saves every new type for students", async () => {
    expect(await actions.createLeaveType(form())).toEqual({
      ok: true,
      data: { id: 1 },
    });
    expect(db.leaveType.create).toHaveBeenCalledWith({
      data: {
        name: "ZZ Sick Leave",
        status: "ACTIVE",
        description: null,
        role: "STUDENT",
      },
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/leave/types");
  });

  it("keeps the saved role on an edit", async () => {
    await actions.updateLeaveType(4, form({ description: "Fever" }));
    expect(db.leaveType.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { name: "ZZ Sick Leave", status: "ACTIVE", description: "Fever" },
      select: { id: true },
    });
  });

  it("refuses a name already used, in another case or spacing", async () => {
    db.leaveType.findMany.mockResolvedValue([{ id: 2, name: "zz sick leave" }]);
    expect(
      await actions.createLeaveType(form({ name: "ZZ  Sick Leave" })),
    ).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: DUPLICATE },
    });
    expect(await actions.updateLeaveType(5, form())).toMatchObject({
      ok: false,
      fieldErrors: { name: DUPLICATE },
    });
    expect(db.leaveType.create).not.toHaveBeenCalled();
    expect(db.leaveType.update).not.toHaveBeenCalled();
  });

  it("lets a leave type keep its own name, in another case", async () => {
    db.leaveType.findMany.mockResolvedValue([{ id: 2, name: "zz sick leave" }]);
    expect(await actions.updateLeaveType(2, form())).toEqual({
      ok: true,
      data: { id: 2 },
    });
  });

  it("names the field when the unique index refuses, and says when the type is gone", async () => {
    db.leaveType.create.mockRejectedValueOnce(prismaError("P2002"));
    expect(await actions.createLeaveType(form())).toMatchObject({
      ok: false,
      fieldErrors: { name: DUPLICATE },
    });
    db.leaveType.update.mockRejectedValueOnce(prismaError("P2025"));
    expect(await actions.updateLeaveType(1, form())).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("refuses an id no row can have", async () => {
    expect(await actions.updateLeaveType("1", form())).toMatchObject({
      ok: false,
    });
    expect(db.leaveType.update).not.toHaveBeenCalled();
  });
});

describe("deleteLeaveType: the delete guard (BR-G3)", () => {
  it("says what it says", () => {
    expect(M.inUse).toBe(
      "This leave type is used by leave requests and can't be deleted.",
    );
  });

  it("refuses a leave type that leave requests use, and deletes nothing", async () => {
    db.leaveRequest.findMany.mockResolvedValue([{ leaveTypeId: 3 }]);
    expect(await actions.deleteLeaveType(3)).toEqual({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
    expect(db.leaveRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { leaveTypeId: { in: [3] } } }),
    );
    expect(db.leaveType.deleteMany).not.toHaveBeenCalled();
  });

  it("gives the same message when the foreign key refuses (P2003)", async () => {
    db.leaveType.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteLeaveType(3)).toEqual({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
  });

  it("deletes a leave type nothing uses", async () => {
    expect(await actions.deleteLeaveType(3)).toEqual({ ok: true });
    expect(db.leaveType.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [3] } },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/leave/types");
  });

  it("says when the leave type is already gone", async () => {
    db.leaveType.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await actions.deleteLeaveType(3)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});
