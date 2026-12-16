// A-49 Department (PRD §4 Staff, BR-G1, BR-G3): the form's schema, the
// manager rule, and the actions' checks against a mocked database: a
// duplicate name in another case or spacing, a manager that isn't a teacher,
// and the delete guard (students, or the foreign key, stop a delete).
// No database is used.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEPARTMENT_MESSAGES as M,
  managerLabel,
  managerProblem,
} from "@/features/staff/departments/rules";
import {
  departmentSchema,
  type DepartmentInput,
} from "@/features/staff/departments/schemas";
import { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));

const db = vi.hoisted(() => ({
  department: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  student: { findMany: vi.fn() },
  staff: { findMany: vi.fn() },
  user: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const { revalidatePath } = await import("next/cache");
const actions = await import("@/features/staff/departments/actions");

const DUPLICATE = "A department with this name already exists";
const TEACHER_ID = "teacher-user-1";

function form(overrides: Partial<DepartmentInput> = {}): DepartmentInput {
  return {
    name: "ZZ Test Dept A",
    status: "ACTIVE",
    managerUserId: "",
    ...overrides,
  };
}

function errorsOf(input: DepartmentInput): Record<string, string> {
  const result = departmentSchema.safeParse(input);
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
  db.department.findMany.mockResolvedValue([]);
  db.department.create.mockResolvedValue({ id: 1 });
  db.department.update.mockResolvedValue({ id: 1 });
  db.department.deleteMany.mockResolvedValue({ count: 1 });
  db.department.findUnique.mockResolvedValue({ managerUserId: null });
  db.student.findMany.mockResolvedValue([]);
  db.staff.findMany.mockResolvedValue([]);
  db.user.findUnique.mockResolvedValue({ role: "teacher", staff: null });
});

describe("departmentSchema", () => {
  it("requires a name: empty or only spaces", () => {
    expect(errorsOf(form({ name: "" }))).toEqual({ name: "Name is required" });
    expect(errorsOf(form({ name: "   " }))).toEqual({
      name: "Name is required",
    });
  });

  it("takes 100 characters, not 101", () => {
    expect(errorsOf(form({ name: "x".repeat(100) }))).toEqual({});
    expect(errorsOf(form({ name: "x".repeat(101) }))).toEqual({
      name: "Name must be 100 characters or less",
    });
  });

  it("saves the name trimmed, with inner spaces collapsed", () => {
    const values = departmentSchema.parse(
      form({ name: "  ZZ   Test \t Dept A  " }),
    );
    expect(values.name).toBe("ZZ Test Dept A");
  });

  it("requires a status", () => {
    expect(errorsOf(form({ status: "" as "ACTIVE" }))).toEqual({
      status: "Status is required",
    });
  });

  it("makes the manager optional: Select One saves NULL", () => {
    expect(departmentSchema.parse(form()).managerUserId).toBeNull();
    expect(
      departmentSchema.parse({ name: "ZZ Test Dept A", status: "ACTIVE" })
        .managerUserId,
    ).toBeNull();
    expect(
      departmentSchema.parse(form({ managerUserId: TEACHER_ID })).managerUserId,
    ).toBe(TEACHER_ID);
  });

  it("takes its own parsed values again, as the server checks what the form sends", () => {
    for (const managerUserId of ["", TEACHER_ID]) {
      const parsed = departmentSchema.parse(form({ managerUserId }));
      expect(departmentSchema.parse(parsed)).toEqual(parsed);
    }
  });

  it("refuses a manager id no account can have", () => {
    expect(errorsOf(form({ managerUserId: "x".repeat(192) }))).toEqual({
      managerUserId: M.managerGone,
    });
  });
});

describe("the manager rule", () => {
  it("allows no manager, or a teacher account with or without a staff row", () => {
    expect(managerProblem(null, null)).toBeNull();
    for (const staffStatus of [null, "ACTIVE"] as const) {
      expect(
        managerProblem(TEACHER_ID, { role: "teacher", staffStatus }),
      ).toBeNull();
    }
  });

  it("refuses an account that isn't a teacher, or none at all", () => {
    for (const account of [
      { role: "student", staffStatus: null },
      { role: "admin", staffStatus: null },
      null,
    ]) {
      expect(managerProblem("some-id", account)).toBe(M.managerGone);
    }
  });

  it("refuses inactive staff (BR-P6), unless the department already has them", () => {
    const inactive = { role: "teacher", staffStatus: "INACTIVE" } as const;
    expect(managerProblem(TEACHER_ID, inactive)).toBe(M.managerGone);
    expect(managerProblem(TEACHER_ID, inactive, "someone-else")).toBe(
      M.managerGone,
    );
    expect(managerProblem(TEACHER_ID, inactive, TEACHER_ID)).toBeNull();
  });

  it("labels a manager with the email, so equal names differ", () => {
    expect(
      managerLabel({ name: "Teacher One", email: "teacher1@school.test" }),
    ).toBe("Teacher One (teacher1@school.test)");
  });
});

describe("createDepartment and updateDepartment", () => {
  it("refuses a name already used, in another case or spacing", async () => {
    db.department.findMany.mockResolvedValue([
      { id: 1, name: "ZZ Test Dept A" },
    ]);
    for (const name of [" zz test dept a ", "ZZ   TEST  DEPT A"]) {
      const result = await actions.createDepartment(form({ name }));
      expect(result).toMatchObject({
        ok: false,
        fieldErrors: { name: DUPLICATE },
      });
    }
    // The query asks for the normalized name; the collation ignores case.
    expect(db.department.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { name: "ZZ TEST DEPT A" } }),
    );
    expect(db.department.create).not.toHaveBeenCalled();
  });

  it("lets a department keep its own name, in another case", async () => {
    db.department.findMany.mockResolvedValue([
      { id: 4, name: "ZZ Test Dept A" },
    ]);
    const result = await actions.updateDepartment(
      4,
      form({ name: "zz test dept a", status: "INACTIVE" }),
    );
    expect(result).toEqual({ ok: true, data: { id: 4 } });
    expect(db.department.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { name: "zz test dept a", status: "INACTIVE", managerUserId: null },
      select: { id: true },
    });
  });

  it("saves NULL for no manager, and a teacher's account id", async () => {
    await actions.createDepartment(form());
    expect(db.user.findUnique).not.toHaveBeenCalled();
    expect(db.department.create).toHaveBeenLastCalledWith({
      data: { name: "ZZ Test Dept A", status: "ACTIVE", managerUserId: null },
      select: { id: true },
    });

    await actions.createDepartment(form({ managerUserId: TEACHER_ID }));
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: TEACHER_ID },
      select: { role: true, staff: { select: { status: true } } },
    });
    expect(db.department.create).toHaveBeenLastCalledWith({
      data: {
        name: "ZZ Test Dept A",
        status: "ACTIVE",
        managerUserId: TEACHER_ID,
      },
      select: { id: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/staff/departments");
  });

  it("saves what the form sends: its parsed values, no manager as null", async () => {
    const sent = departmentSchema.parse(form({ name: " ZZ Test  Dept B " }));
    expect(await actions.createDepartment(sent)).toEqual({
      ok: true,
      data: { id: 1 },
    });
    expect(db.department.create).toHaveBeenCalledWith({
      data: { name: "ZZ Test Dept B", status: "ACTIVE", managerUserId: null },
      select: { id: true },
    });
  });

  it("refuses inactive staff as a new manager, but keeps a department's own", async () => {
    db.user.findUnique.mockResolvedValue({
      role: "teacher",
      staff: { status: "INACTIVE" },
    });
    expect(
      await actions.createDepartment(form({ managerUserId: TEACHER_ID })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { managerUserId: M.managerGone },
    });
    expect(db.department.create).not.toHaveBeenCalled();

    // Department 1 is managed by them already: the edit may keep them.
    db.department.findUnique.mockResolvedValue({ managerUserId: TEACHER_ID });
    expect(
      await actions.updateDepartment(1, form({ managerUserId: TEACHER_ID })),
    ).toEqual({ ok: true, data: { id: 1 } });
    expect(db.department.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { managerUserId: true },
    });

    // Another department may not take them.
    db.department.findUnique.mockResolvedValue({ managerUserId: null });
    expect(
      await actions.updateDepartment(2, form({ managerUserId: TEACHER_ID })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { managerUserId: M.managerGone },
    });
  });

  it("refuses a manager that isn't a teacher account", async () => {
    for (const account of [{ role: "student" }, { role: "admin" }, null]) {
      db.user.findUnique.mockResolvedValue(account);
      const result = await actions.createDepartment(
        form({ managerUserId: "some-id" }),
      );
      expect(result).toMatchObject({
        ok: false,
        fieldErrors: { managerUserId: M.managerGone },
      });
    }
    expect(db.department.create).not.toHaveBeenCalled();
  });

  it("names the field when the database refuses: name taken, manager gone", async () => {
    db.department.create.mockRejectedValueOnce(prismaError("P2002"));
    expect(await actions.createDepartment(form())).toMatchObject({
      fieldErrors: { name: DUPLICATE },
    });
    db.department.update.mockRejectedValueOnce(prismaError("P2003"));
    expect(
      await actions.updateDepartment(1, form({ managerUserId: TEACHER_ID })),
    ).toMatchObject({ fieldErrors: { managerUserId: M.managerGone } });
    db.department.update.mockRejectedValueOnce(prismaError("P2025"));
    expect(await actions.updateDepartment(1, form())).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
      error: "This department no longer exists",
    });
  });
});

describe("deleteDepartment: the delete guard (BR-G3)", () => {
  it("says what it says", () => {
    expect(M.inUse).toBe(
      "This department has staff or students and can't be deleted.",
    );
  });

  it("refuses a department that staff have, and deletes nothing", async () => {
    db.staff.findMany.mockResolvedValue([{ departmentId: 3 }]);
    expect(await actions.deleteDepartment(3)).toEqual({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
    expect(db.staff.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { departmentId: { in: [3] } } }),
    );
    expect(db.department.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a department that students have, and deletes nothing", async () => {
    db.student.findMany.mockResolvedValue([{ departmentId: 3 }]);
    expect(await actions.deleteDepartment(3)).toEqual({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
    expect(db.student.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { departmentId: { in: [3] } } }),
    );
    expect(db.department.deleteMany).not.toHaveBeenCalled();
  });

  it("gives the same message when the foreign key refuses (P2003)", async () => {
    db.department.deleteMany.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteDepartment(3)).toEqual({
      ok: false,
      error: M.inUse,
      code: "IN_USE",
    });
  });

  it("deletes a department nothing uses", async () => {
    expect(await actions.deleteDepartment(3)).toEqual({ ok: true });
    expect(db.department.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [3] } },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/staff/departments");
  });

  it("says when the department is already gone", async () => {
    db.department.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await actions.deleteDepartment(3)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});
