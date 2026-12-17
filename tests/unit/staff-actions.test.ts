// A-48 Create / Edit Staff and A-47's delete, against an in-memory stand-in
// for the database: the role is always Teacher (BR-P7), the Staff Id, email
// and phone are unique (BR-P4; the Staff Id ignoring case, the phone by its
// digits), the login is made in the same transaction (BR-P5), Inactive ends
// the sessions (BR-P6), and a delete says why it is refused (BR-G3).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logActionError: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async () => ({ user: { id: "u-admin", role: "admin" } })),
}));
vi.mock("@/lib/accounts", () => ({
  prepareLogin: vi.fn(async () => ({
    userId: "u-new",
    credential: {
      id: "acc-new",
      providerId: "credential",
      accountId: "u-new",
      password: "hash",
    },
  })),
  createLoginUser: vi.fn(),
}));
vi.mock("@/lib/uploads", () => ({
  checkImage: vi.fn(),
  checkDocument: vi.fn(),
  storeFiles: vi.fn(async () => []),
  createFileRow: vi.fn(),
  removeStoredFiles: vi.fn(),
}));

type UserRow = { id: string; email: string; role: string; name: string };
type StaffRow = {
  id: number;
  userId: string;
  staffCode: string;
  phoneDigits: string;
  firstName: string;
  lastName: string | null;
  designationId: number;
  departmentId: number;
};
type UserWhere = {
  id?: string | { not: string };
  email?: string;
  role?: string;
};
type StaffWhere = {
  staffCode?: string;
  phoneDigits?: string;
  userId?: { not: string };
};

const store = vi.hoisted(() => ({
  users: [] as UserRow[],
  staff: [] as StaffRow[],
  assigned: 0,
  scheduled: 0,
  managed: 0,
  uploaded: 0,
}));

const db = vi.hoisted(() => {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  function matchUser(user: UserRow, where: UserWhere): boolean {
    if (typeof where.id === "string" && user.id !== where.id) return false;
    if (typeof where.id === "object" && user.id === where.id.not) return false;
    if (where.email !== undefined && !same(user.email, where.email)) {
      return false;
    }
    return where.role === undefined || user.role === where.role;
  }
  const prisma = {
    designation: {
      findMany: vi.fn(async () => [
        { id: 1, name: "Teacher", status: "ACTIVE" },
      ]),
    },
    department: {
      findMany: vi.fn(async () => [
        { id: 2, name: "Science", status: "ACTIVE" },
      ]),
      count: vi.fn(async () => store.managed),
    },
    staff: {
      // The collation ignores case: so does this stand-in.
      findFirst: vi.fn(async ({ where }: { where: StaffWhere }) => {
        const found = store.staff.find(
          (row) =>
            (where.staffCode === undefined ||
              same(row.staffCode, where.staffCode)) &&
            (where.phoneDigits === undefined ||
              row.phoneDigits === where.phoneDigits) &&
            (where.userId === undefined || row.userId !== where.userId.not),
        );
        return found ? { id: found.id } : null;
      }),
      create: vi.fn(async () => ({ id: 99 })),
      update: vi.fn(async () => ({ id: 1 })),
      delete: vi.fn(async () => ({ id: 1 })),
    },
    staffDocument: { createMany: vi.fn(), deleteMany: vi.fn() },
    user: {
      findFirst: vi.fn(async ({ where }: { where: UserWhere }) => {
        const user = store.users.find((row) => matchUser(row, where));
        if (!user) return null;
        const staff = store.staff.find((row) => row.userId === user.id);
        return {
          id: user.id,
          name: user.name,
          staff: staff ? { ...staff, imageFile: null, documents: [] } : null,
        };
      }),
      update: vi.fn(),
      delete: vi.fn(),
    },
    session: { deleteMany: vi.fn() },
    subjectAssignItem: { count: vi.fn(async () => store.assigned) },
    classRoutine: { count: vi.fn(async () => store.scheduled) },
    uploadedFile: {
      count: vi.fn(async () => store.uploaded),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(
    async (work: (tx: typeof prisma) => Promise<unknown>) => work(prisma),
  );
  return prisma;
});
vi.mock("@/lib/db", () => ({ prisma: db }));

const { createLoginUser, prepareLogin } = await import("@/lib/accounts");
const actions = await import("@/features/staff/staff/actions");
const { STAFF_MESSAGES: M } = await import("@/features/staff/staff/rules");

const SEEDED_TEACHER: UserRow = {
  id: "u-teacher1",
  email: "teacher1@school.test",
  role: "teacher",
  name: "Teacher One",
};
const STAFF_USER: UserRow = {
  id: "u-staff",
  email: "zz.staff@school.test",
  role: "teacher",
  name: "ZZ Staff",
};

function form(fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  const values: Record<string, string> = {
    staffCode: "ZZS-002",
    role: "TEACHER",
    designationId: "1",
    departmentId: "2",
    firstName: "Samuel",
    lastName: "Turner",
    gender: "MALE",
    dateOfBirth: "1990-04-04",
    maritalStatus: "UNMARRIED",
    status: "ACTIVE",
    email: "ZZ.New@School.test",
    phone: "+1 (617) 555-0199",
    basicSalary: "12500.50",
    passwordMode: "DEFAULT",
    ...fields,
  };
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError(`failed: ${code}`, {
    code,
    clientVersion: "test",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  store.users = [
    SEEDED_TEACHER,
    STAFF_USER,
    { id: "u-admin", email: "admin1@school.test", role: "admin", name: "A" },
    { id: "u-student", email: "s@school.test", role: "student", name: "S" },
  ];
  store.staff = [
    {
      id: 1,
      userId: STAFF_USER.id,
      staffCode: "ZZS-001",
      phoneDigits: "16175550113",
      firstName: "ZZ",
      lastName: "Staff",
      designationId: 1,
      departmentId: 2,
    },
  ];
  store.assigned = 0;
  store.scheduled = 0;
  store.managed = 0;
  store.uploaded = 0;
});

describe("createStaff", () => {
  it("makes the teacher's login and staff row in one transaction (BR-P5)", async () => {
    expect(await actions.createStaff(form())).toEqual({
      ok: true,
      data: { userId: "u-new" },
    });
    expect(prepareLogin).toHaveBeenCalledWith("123456");
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(createLoginUser).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ userId: "u-new" }),
      {
        name: "Samuel Turner",
        email: "zz.new@school.test",
        phone: "+1 (617) 555-0199",
        dateOfBirth: new Date("1990-04-04T00:00:00.000Z"),
        role: "teacher",
      },
    );
    expect(db.staff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "u-new",
        staffCode: "ZZS-002",
        phoneDigits: "16175550199",
        basicSalary: "12500.50",
        lastName: "Turner",
        fatherName: null,
        joiningDate: null,
        imageFileId: null,
        // The default password must be changed at the first sign-in.
        mustChangePassword: true,
      }),
      select: { id: true },
    });
  });

  it("saves a teacher whatever role the request says (BR-P7)", async () => {
    for (const role of ["ADMIN", "admin", "STUDENT", ""]) {
      vi.mocked(createLoginUser).mockClear();
      expect(await actions.createStaff(form({ role }))).toMatchObject({
        ok: true,
      });
      expect(vi.mocked(createLoginUser).mock.calls[0]?.[2]).toMatchObject({
        role: "teacher",
      });
    }
  });

  it("hashes a custom password and asks for no change", async () => {
    await actions.createStaff(
      form({
        passwordMode: "CUSTOM",
        password: "Teacher-2026",
        confirmPassword: "Teacher-2026",
      }),
    );
    expect(prepareLogin).toHaveBeenCalledWith("Teacher-2026");
    expect(db.staff.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mustChangePassword: false }),
      }),
    );
  });

  it("refuses a Staff Id taken in another case", async () => {
    expect(await actions.createStaff(form({ staffCode: "zzs-001" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { staffCode: M.staffCodeTaken },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(prepareLogin).not.toHaveBeenCalled();
  });

  it("refuses a phone another staff member has, written differently", async () => {
    expect(
      await actions.createStaff(form({ phone: "1 617 555 0113" })),
    ).toMatchObject({ fieldErrors: { phone: M.phoneTaken } });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an email any user has, in any case (BR-P4)", async () => {
    for (const email of ["TEACHER1@school.test", "admin1@school.test"]) {
      expect(await actions.createStaff(form({ email }))).toMatchObject({
        fieldErrors: { email: M.emailTaken },
      });
    }
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a designation or department no longer offered", async () => {
    expect(
      await actions.createStaff(
        form({ designationId: "7", departmentId: "8" }),
      ),
    ).toMatchObject({
      fieldErrors: {
        designationId: M.designationGone,
        departmentId: M.departmentGone,
      },
    });
  });

  it("names the field when the unique index refuses (P2002)", async () => {
    db.$transaction.mockImplementationOnce(async () => {
      // Another admin took the Staff Id between the check and the write.
      store.staff.push({ ...store.staff[0]!, id: 2, staffCode: "ZZS-002" });
      throw prismaError("P2002");
    });
    expect(await actions.createStaff(form())).toMatchObject({
      fieldErrors: { staffCode: M.staffCodeTaken },
    });
  });

  it("saves nothing for a form that fails its schema", async () => {
    expect(await actions.createStaff(form({ basicSalary: "-1" }))).toEqual({
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { basicSalary: "Basic Salary must be 0 or more" },
    });
    expect(await actions.createStaff("not a form")).toMatchObject({
      ok: false,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("updateStaff", () => {
  it("updates the staff row and the login: name, email, phone, birth", async () => {
    const result = await actions.updateStaff(
      STAFF_USER.id,
      form({ staffCode: "ZZS-001", email: "zz.changed@school.test" }),
    );
    expect(result).toEqual({ ok: true, data: { userId: STAFF_USER.id } });
    expect(db.staff.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: expect.objectContaining({ staffCode: "ZZS-001" }),
    });
    expect(db.staff.create).not.toHaveBeenCalled();
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: STAFF_USER.id },
      data: {
        name: "Samuel Turner",
        email: "zz.changed@school.test",
        phone: "+1 (617) 555-0199",
        dateOfBirth: new Date("1990-04-04T00:00:00.000Z"),
      },
    });
    expect(db.session.deleteMany).not.toHaveBeenCalled();
  });

  it("keeps its own Staff Id (any case), phone and email", async () => {
    expect(
      await actions.updateStaff(
        STAFF_USER.id,
        form({
          staffCode: "zzs-001",
          phone: "+1 617 555 0113",
          email: "ZZ.Staff@school.test",
        }),
      ),
    ).toMatchObject({ ok: true });
  });

  it("creates the staff row of a teacher made by the seed", async () => {
    expect(
      await actions.updateStaff(
        SEEDED_TEACHER.id,
        form({ email: "teacher1@school.test" }),
      ),
    ).toMatchObject({ ok: true });
    expect(db.staff.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: SEEDED_TEACHER.id,
        staffCode: "ZZS-002",
      }),
      select: { id: true },
    });
    expect(db.staff.update).not.toHaveBeenCalled();
  });

  it("ends the sessions of a staff member set Inactive (BR-P6)", async () => {
    await actions.updateStaff(
      STAFF_USER.id,
      form({ staffCode: "ZZS-001", status: "INACTIVE" }),
    );
    expect(db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: STAFF_USER.id },
    });
  });

  it("never touches the password or the role", async () => {
    await actions.updateStaff(STAFF_USER.id, form({ staffCode: "ZZS-001" }));
    expect(prepareLogin).not.toHaveBeenCalled();
    const data = vi.mocked(db.user.update).mock.calls[0]?.[0];
    expect(JSON.stringify(data)).not.toContain("role");
  });

  it("answers 'no longer exists' for an id that isn't a teacher's", async () => {
    for (const id of ["u-admin", "u-student", "u-gone"]) {
      expect(await actions.updateStaff(id, form())).toEqual({
        ok: false,
        error: M.notFound,
        code: "NOT_FOUND",
      });
    }
    expect(await actions.updateStaff("../x", form())).toMatchObject({
      ok: false,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("deleteStaff: the guards (BR-G3)", () => {
  it.each([
    [
      "assigned",
      "ZZ Staff can't be deleted because they are assigned in Subject Assign. Set them Inactive instead.",
    ],
    [
      "scheduled",
      "ZZ Staff can't be deleted because they are in the class routine. Set them Inactive instead.",
    ],
    [
      "managed",
      "ZZ Staff can't be deleted because they manage a department. Set them Inactive instead.",
    ],
    [
      "uploaded",
      "ZZ Staff can't be deleted because they uploaded files. Set them Inactive instead.",
    ],
  ] as const)(
    "refuses one who is %s, and deletes nothing",
    async (key, message) => {
      store[key] = 1;
      expect(await actions.deleteStaff(STAFF_USER.id)).toEqual({
        ok: false,
        error: message,
        code: "IN_USE",
      });
      expect(db.$transaction).not.toHaveBeenCalled();
    },
  );

  it("names Subject Assign before the class routine", async () => {
    store.assigned = 1;
    store.scheduled = 1;
    expect(await actions.deleteStaff(STAFF_USER.id)).toMatchObject({
      error:
        "ZZ Staff can't be deleted because they are assigned in Subject Assign. Set them Inactive instead.",
    });
  });

  it("names a teacher without a staff row by their user name", async () => {
    store.managed = 1;
    expect(await actions.deleteStaff(SEEDED_TEACHER.id)).toMatchObject({
      error:
        "Teacher One can't be deleted because they manage a department. Set them Inactive instead.",
    });
  });

  it("says so when the foreign key refuses (P2003)", async () => {
    db.user.delete.mockRejectedValueOnce(prismaError("P2003"));
    expect(await actions.deleteStaff(STAFF_USER.id)).toEqual({
      ok: false,
      error: M.linkedRecords,
      code: "IN_USE",
    });
  });

  it("deletes documents, staff row, file rows and user, in that order", async () => {
    expect(await actions.deleteStaff(STAFF_USER.id)).toEqual({ ok: true });
    expect(db.staffDocument.deleteMany).toHaveBeenCalledWith({
      where: { staffId: 1 },
    });
    expect(db.staff.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    expect(db.user.delete).toHaveBeenCalledWith({
      where: { id: STAFF_USER.id },
    });
    const order = [
      vi.mocked(db.staffDocument.deleteMany).mock.invocationCallOrder[0],
      vi.mocked(db.staff.delete).mock.invocationCallOrder[0],
      vi.mocked(db.user.delete).mock.invocationCallOrder[0],
    ];
    expect(order).toEqual([...order].sort((a = 0, b = 0) => a - b));
  });

  it("deletes a teacher without a staff row: just the user", async () => {
    expect(await actions.deleteStaff(SEEDED_TEACHER.id)).toEqual({ ok: true });
    expect(db.staff.delete).not.toHaveBeenCalled();
    expect(db.user.delete).toHaveBeenCalledWith({
      where: { id: SEEDED_TEACHER.id },
    });
  });

  it("never deletes an admin or a student through this page", async () => {
    for (const id of ["u-admin", "u-student"]) {
      expect(await actions.deleteStaff(id)).toMatchObject({
        code: "NOT_FOUND",
      });
    }
    expect(db.user.delete).not.toHaveBeenCalled();
  });
});
