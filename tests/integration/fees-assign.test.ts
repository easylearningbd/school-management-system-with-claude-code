// Fees Assign on the real database (school_test; A-56/A-57, BR-F2, BR-F6,
// OQ-12, OQ-13): a save makes the ticked students × the ticked fees,
// copying each fees master's amount, skips a fee a student has from
// another assign (uq_student_fee_student_master), removes the assign's
// unticked fees, and refuses the whole save when one of those has payment
// history (a payment, reverted or not); the Fees Master lock (a master with student fees keeps its
// group, type and amount, and can't be deleted). Every test runs inside a
// transaction that is always rolled back; the actions write through it.
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

const current = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
  role: "admin" as "admin" | "teacher" | "student",
  userId: "",
  sessionId: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getWorkingSession: vi.fn(async () => ({
    id: current.sessionId,
    name: "test",
  })),
  getCurrentSession: vi.fn(async () => ({
    id: current.sessionId,
    name: "test",
  })),
}));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(current.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: current.userId, role: current.role } };
  }),
}));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  // The transaction's client while a test runs, the real one otherwise. A
  // transaction has no $transaction of its own: the work runs in it.
  const prisma = new Proxy(real.prisma, {
    get(target, key) {
      const tx = current.tx;
      if (tx && key === "$transaction") {
        return async (work: unknown) => {
          if (typeof work === "function") return work(tx);
          throw new Error("a batch transaction isn't expected here");
        };
      }
      const client: object = tx ?? target;
      const value: unknown = Reflect.get(client, key);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
  return { prisma };
});

const { prisma } = await import("@/lib/db");
const {
  deleteFeesAssign,
  getFeesAssignStudents,
  getFeesAssignView,
  saveFeesAssign,
} = await import("@/features/fees/assign/actions");
const { getFeesAssignForEdit, listFeesAssigns } =
  await import("@/features/fees/assign/queries");
const { FEES_ASSIGN_MESSAGES: M } =
  await import("@/features/fees/assign/rules");
const { deleteFeesMaster, updateFeesMaster } =
  await import("@/features/fees/masters/actions");
const { myStudentFees, studentDueFees, studentFees } =
  await import("@/features/fees/student-fees/queries");
const { deleteStudent } = await import("@/features/students/students/actions");
const { STUDENT_MESSAGES } = await import("@/features/students/students/rules");
const { FEES_MASTER_MESSAGES: MM } =
  await import("@/features/fees/masters/rules");

class Rollback extends Error {}

/** Runs `work` in a transaction the actions write through, and undoes it all. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(
      async (tx) => {
        current.tx = tx;
        try {
          await work(tx);
        } finally {
          current.tx = null;
        }
        throw new Rollback();
      },
      { timeout: 30_000 },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

type Db = Prisma.TransactionClient;

/**
 * A class whose Class Setup links ZZ A and ZZ B (ZZ C is not linked); in ZZ
 * A students 1 (Male), 2 (Female, Regular category) and an inactive 3, in
 * ZZ B student 4. A fees group with fee 1 (100.00, fixed fine 5.00) and
 * fee 2 (45.00, 2.5 %), an inactive fee 3, and fees masters of another
 * group, of another session and of an online admission group.
 */
async function fixture(db: Db) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await db.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const sessionId = session.id;
  current.sessionId = sessionId;
  const other = await db.academicSession.create({
    data: { name: `ZZ${tag}`.slice(0, 20) },
  });

  const schoolClass = await db.schoolClass.create({
    data: { name: `ZZ Int FA Class ${tag}` },
  });
  const section = (name: string) =>
    db.section.create({ data: { name: `ZZ Int ${name} ${tag}` } });
  const secA = await section("FA");
  const secB = await section("FB");
  const secC = await section("FC");
  const setup = await db.classSetup.create({
    data: { classId: schoolClass.id },
  });
  for (const sec of [secA, secB]) {
    await db.classSetupSection.create({
      data: { classSetupId: setup.id, sectionId: sec.id },
    });
  }

  const user = (id: string, role: string, name = `ZZ Int ${id}`) =>
    db.user.create({
      data: {
        id: `zz-int-fa-${tag}-${id}`,
        name,
        email: `zz-int-fa-${tag}-${id}@school.test`,
        role,
      },
    });
  const admin = await user("a1", "admin", "ZZ Int Admin One");
  const guardian = await db.guardian.create({
    data: {
      name: `ZZ Int FA Guardian ${tag}`,
      phone: "+8801700000000",
      phoneDigits: `882${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });
  const category = await db.studentCategory.create({
    data: { name: `ZZ Int Regular ${tag}` },
  });

  async function student(
    no: number,
    sectionId: number,
    data: Partial<Prisma.StudentUncheckedCreateInput> = {},
  ) {
    const login = await user(`s${no}`, "student");
    const created = await db.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZF${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Student ${no}`,
        dateOfBirth: new Date("2015-01-01"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
        ...data,
      },
    });
    const enrollment = await db.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId,
        classId: schoolClass.id,
        sectionId,
        rollNo: no,
      },
    });
    return { id: created.id, enrollmentId: enrollment.id, userId: login.id };
  }
  const s1 = await student(1, secA.id, { gender: "MALE" });
  const s2 = await student(2, secA.id, {
    gender: "FEMALE",
    studentCategoryId: category.id,
  });
  const s3 = await student(3, secA.id, { status: "INACTIVE" });
  const s4 = await student(4, secB.id, { gender: "MALE" });

  const group = (name: string, data: Partial<Prisma.FeesGroupCreateInput>) =>
    db.feesGroup.create({ data: { name: `${name} ${tag}`, ...data } });
  const fees = await group("ZZ Int Fees Group", {});
  const otherGroup = await group("ZZ Int Other Group", {});
  const admission = await group("ZZ Int Admission", {
    isOnlineAdmissionFee: true,
  });
  const type = (no: number) =>
    db.feesType.create({ data: { name: `ZZ Int Fee ${no} ${tag}` } });
  const [t1, t2, t3] = [await type(1), await type(2), await type(3)];
  const master = (data: Prisma.FeesMasterUncheckedCreateInput) =>
    db.feesMaster.create({ data, select: { id: true } });
  const m1 = await master({
    sessionId,
    feesGroupId: fees.id,
    feesTypeId: t1.id,
    dueDate: new Date("2027-01-10"),
    amount: "100.00",
    fineType: "FIXED",
    fineAmount: "5.00",
  });
  const m2 = await master({
    sessionId,
    feesGroupId: fees.id,
    feesTypeId: t2.id,
    dueDate: new Date("2026-12-10"),
    amount: "45.00",
    fineType: "PERCENTAGE",
    finePercentage: "2.50",
    fineAmount: "1.13",
  });
  const inactive = await master({
    sessionId,
    feesGroupId: fees.id,
    feesTypeId: t3.id,
    dueDate: new Date("2027-02-10"),
    amount: "30.00",
    status: "INACTIVE",
  });
  const ofOtherGroup = await master({
    sessionId,
    feesGroupId: otherGroup.id,
    feesTypeId: t1.id,
    dueDate: new Date("2027-01-10"),
    amount: "10.00",
  });
  const ofOtherSession = await master({
    sessionId: other.id,
    feesGroupId: fees.id,
    feesTypeId: t1.id,
    dueDate: new Date("2026-01-10"),
    amount: "90.00",
  });
  const ofAdmission = await master({
    sessionId,
    feesGroupId: admission.id,
    feesTypeId: t1.id,
    dueDate: new Date("2027-01-10"),
    amount: "20.00",
  });

  current.role = "admin";
  current.userId = admin.id;
  return {
    tag,
    sessionId,
    otherSessionId: other.id,
    admin: admin.id,
    classId: schoolClass.id,
    className: schoolClass.name,
    secA: secA.id,
    secAName: secA.name,
    secB: secB.id,
    secC: secC.id,
    category: category.id,
    s1,
    s2,
    s3,
    s4,
    group: fees.id,
    groupName: fees.name,
    otherGroup: otherGroup.id,
    admission: admission.id,
    t1: t1.id,
    t1Name: t1.name,
    t2: t2.id,
    m1: m1.id,
    m2: m2.id,
    inactive: inactive.id,
    ofOtherGroup: ofOtherGroup.id,
    ofOtherSession: ofOtherSession.id,
    ofAdmission: ofAdmission.id,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** The form: the group for the class's ZZ A, students 1 and 2 × fees 1 and 2. */
function form(f: Fixture, overrides: Record<string, unknown> = {}) {
  return {
    feesGroupId: String(f.group),
    classId: String(f.classId),
    sectionId: String(f.secA),
    gender: "",
    studentCategoryId: "",
    feesMasterIds: [f.m1, f.m2],
    studentIds: [f.s1.id, f.s2.id],
    ...overrides,
  };
}

async function save(id: number | null, input: Record<string, unknown>) {
  const result = await saveFeesAssign(id, input);
  if (!result.ok) throw new Error(`not saved: ${result.error}`);
  if (!result.data) throw new Error("saved without its counts");
  return result.data;
}

/**
 * A payment of one of the assign's fees, as Fees Collect saves it: active
 * (the fee PAID) or reverted (the fee UNPAID again, the row kept).
 */
async function payFee(
  db: Db,
  f: Fixture,
  where: { assignId: number; studentId: number; feesMasterId: number },
  reverted = false,
): Promise<void> {
  const fee = await db.studentFee.findFirstOrThrow({
    where: {
      feesAssignId: where.assignId,
      studentId: where.studentId,
      feesMasterId: where.feesMasterId,
    },
    select: { id: true, amount: true },
  });
  await db.feePayment.create({
    data: {
      studentFeeId: fee.id,
      studentId: where.studentId,
      amount: fee.amount,
      discount: 0,
      tax: 0,
      fine: 0,
      totalPaid: fee.amount,
      paymentMethod: "CASH",
      paymentDate: new Date("2026-01-05T00:00:00Z"),
      collectedById: f.admin,
      revertedAt: reverted ? new Date() : null,
      revertedById: reverted ? f.admin : null,
    },
  });
  if (!reverted) {
    await db.studentFee.update({
      where: { id: fee.id },
      data: { status: "PAID", paidAmount: fee.amount },
    });
  }
}

/** An assign's fees: "student:master amount paid status" lines. */
async function feesOf(db: Db, assignId: number): Promise<string[]> {
  const rows = await db.studentFee.findMany({
    where: { feesAssignId: assignId },
    select: {
      studentId: true,
      feesMasterId: true,
      amount: true,
      discount: true,
      taxAmount: true,
      paidAmount: true,
      status: true,
    },
  });
  return rows
    .map(
      (row) =>
        `${row.studentId}:${row.feesMasterId} ${row.amount.toFixed(2)} ` +
        `-${row.discount.toFixed(2)} +${row.taxAmount.toFixed(2)} ` +
        `paid ${row.paidAmount.toFixed(2)} ${row.status}`,
    )
    .sort();
}

const unpaid = (studentId: number, masterId: number, amount: string) =>
  `${studentId}:${masterId} ${amount} -0.00 +0.00 paid 0.00 UNPAID`;

async function assignCount(db: Db, f: Fixture): Promise<number> {
  return db.feesAssign.count({ where: { classId: f.classId } });
}

describe("saveFeesAssign: a new assign", () => {
  it("adds the ticked students × fees, each with its master's amount (OQ-13: no discount or tax)", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const saved = await save(null, form(f));
      expect(saved).toEqual({
        id: expect.any(Number),
        added: 4,
        removed: 0,
        skipped: 0,
      });
      expect(await feesOf(db, saved.id)).toEqual(
        [
          unpaid(f.s1.id, f.m1, "100.00"),
          unpaid(f.s1.id, f.m2, "45.00"),
          unpaid(f.s2.id, f.m1, "100.00"),
          unpaid(f.s2.id, f.m2, "45.00"),
        ].sort(),
      );
      expect(
        await db.feesAssign.findUniqueOrThrow({
          where: { id: saved.id },
          select: {
            sessionId: true,
            feesGroupId: true,
            classId: true,
            sectionId: true,
            gender: true,
            studentCategoryId: true,
            createdById: true,
            updatedById: true,
          },
        }),
      ).toEqual({
        sessionId: f.sessionId,
        feesGroupId: f.group,
        classId: f.classId,
        sectionId: f.secA,
        gender: null,
        studentCategoryId: null,
        createdById: f.admin,
        updatedById: f.admin,
      });
    });
  });

  it("keeps the filters, and lists and shows the assign", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const saved = await save(
        null,
        form(f, {
          gender: "FEMALE",
          studentCategoryId: String(f.category),
          studentIds: [f.s2.id],
        }),
      );
      expect(saved.added).toBe(2);
      const page = await listFeesAssigns(f.sessionId, { q: f.tag });
      expect(page.rows).toEqual([
        {
          id: saved.id,
          group: f.groupName,
          classSection: `${f.className} (${f.secAName})`,
          category: `ZZ Int Regular ${f.tag}`,
          gender: "Female",
          students: 1,
        },
      ]);
      const view = await getFeesAssignView(saved.id);
      expect(view.ok && view.data?.rows.map((row) => row.feesType)).toEqual([
        // By due date: fee 2 (10 Dec) before fee 1 (10 Jan).
        `ZZ Int Fee 2 ${f.tag}`,
        f.t1Name,
      ]);
      expect(view.ok && view.data?.rows[0]).toMatchObject({
        studentName: "ZZ Int Student 2",
        classSection: `${f.className} (${f.secAName})`,
        mobile: "+8801700000000",
      });
    });
  });

  it("refuses an online admission group, and a section Class Setup doesn't link (BR-F6, BR-A1)", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await saveFeesAssign(
          null,
          form(f, {
            feesGroupId: String(f.admission),
            feesMasterIds: [f.ofAdmission],
          }),
        ),
      ).toMatchObject({
        ok: false,
        fieldErrors: { feesGroupId: M.admissionGroup },
      });
      expect(
        await saveFeesAssign(null, form(f, { sectionId: String(f.secC) })),
      ).toMatchObject({
        ok: false,
        fieldErrors: { sectionId: M.selectSection },
      });
      expect(await assignCount(db, f)).toBe(0);
    });
  });

  it("refuses a fee of another group, of another session, or an inactive one", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      for (const masterId of [f.ofOtherGroup, f.ofOtherSession, f.inactive]) {
        expect(
          await saveFeesAssign(null, form(f, { feesMasterIds: [masterId] })),
        ).toEqual({
          ok: false,
          error: M.feesChanged,
          fieldErrors: { feesMasterIds: M.feesChanged },
          code: "STALE",
        });
      }
      expect(await assignCount(db, f)).toBe(0);
    });
  });

  it("refuses a student of another section, an inactive one, or one the filters leave out", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const refusals = [
        form(f, { studentIds: [f.s4.id] }),
        form(f, { studentIds: [f.s3.id] }),
        form(f, { gender: "FEMALE", studentIds: [f.s1.id] }),
        form(f, {
          studentCategoryId: String(f.category),
          studentIds: [f.s1.id],
        }),
      ];
      for (const input of refusals) {
        expect(await saveFeesAssign(null, input)).toMatchObject({
          ok: false,
          error: M.studentsChanged,
          code: "STALE",
        });
      }
      expect(await assignCount(db, f)).toBe(0);
    });
  });

  it("opens the existing assign of the group for the class-section instead of a second one", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const first = await save(null, form(f, { studentIds: [f.s1.id] }));
      expect(await saveFeesAssign(null, form(f))).toEqual({
        ok: false,
        code: "EXISTS",
        existingId: first.id,
        error: M.exists(f.groupName, `${f.className} (${f.secAName})`),
      });
      expect(await assignCount(db, f)).toBe(1);
      expect(await feesOf(db, first.id)).toHaveLength(2);
    });
  });

  it("skips a fee a student has from another assign, and counts it", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const inA = await save(
        null,
        form(f, { studentIds: [f.s1.id], feesMasterIds: [f.m1] }),
      );
      // Student 1 moves to ZZ B, where the group is assigned too.
      await db.studentEnrollment.update({
        where: { id: f.s1.enrollmentId },
        data: { sectionId: f.secB },
      });
      const inB = await save(
        null,
        form(f, {
          sectionId: String(f.secB),
          studentIds: [f.s1.id, f.s4.id],
          feesMasterIds: [f.m1],
        }),
      );
      expect(inB).toMatchObject({ added: 1, removed: 0, skipped: 1 });
      expect(M.created(inB.added, inB.skipped)).toBe(
        "1 fee assigned, 1 skipped (already assigned)",
      );
      expect(await feesOf(db, inB.id)).toEqual([
        unpaid(f.s4.id, f.m1, "100.00"),
      ]);
      expect(await feesOf(db, inA.id)).toEqual([
        unpaid(f.s1.id, f.m1, "100.00"),
      ]);
    });
  });
});

describe("saveFeesAssign: an edit", () => {
  it("adds the newly ticked, removes the unticked, and keeps group, class and section", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f, { feesMasterIds: [f.m1] }));
      const edited = await save(
        id,
        form(f, {
          // Locked on Edit: the saved ones count.
          feesGroupId: String(f.otherGroup),
          sectionId: String(f.secB),
          studentIds: [f.s1.id],
          feesMasterIds: [f.m1, f.m2],
        }),
      );
      expect(edited).toEqual({ id, added: 1, removed: 1, skipped: 0 });
      expect(await feesOf(db, id)).toEqual(
        [
          unpaid(f.s1.id, f.m1, "100.00"),
          unpaid(f.s1.id, f.m2, "45.00"),
        ].sort(),
      );
      expect(
        await db.feesAssign.findUniqueOrThrow({
          where: { id },
          select: { feesGroupId: true, sectionId: true },
        }),
      ).toEqual({ feesGroupId: f.group, sectionId: f.secA });
    });
  });

  it("still shows an assigned student the filters leave out, or who left the class", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f));
      await db.studentEnrollment.update({
        where: { id: f.s2.enrollmentId },
        data: { sectionId: f.secB },
      });
      const loaded = await getFeesAssignStudents({
        classId: String(f.classId),
        sectionId: String(f.secA),
        assignId: id,
      });
      expect(
        loaded.ok &&
          loaded.data?.students.map((s) => [s.id, s.inClass, s.assigned]),
      ).toEqual([
        [f.s1.id, true, true],
        [f.s2.id, false, true],
      ]);
      // Gender = Male: student 2 (Female, now in ZZ B) is still in the
      // assign, so the save keeps her.
      expect(await save(id, form(f, { gender: "MALE" }))).toEqual({
        id,
        added: 0,
        removed: 0,
        skipped: 0,
      });
      expect(await feesOf(db, id)).toHaveLength(4);
    });
  });

  it("keeps an inactive fee the assign has, but a newly ticked one must be active", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f, { feesMasterIds: [f.m1] }));
      expect(
        await saveFeesAssign(
          id,
          form(f, { feesMasterIds: [f.m1, f.inactive] }),
        ),
      ).toMatchObject({ ok: false, code: "STALE" });
      await db.feesMaster.update({
        where: { id: f.m1 },
        data: { status: "INACTIVE" },
      });
      expect(await save(id, form(f, { feesMasterIds: [f.m1] }))).toEqual({
        id,
        added: 0,
        removed: 0,
        skipped: 0,
      });
    });
  });

  it.each([
    ["an active", false],
    ["only a reverted", true],
  ])(
    "refuses the whole save when a fee it would remove has %s payment",
    async (_, reverted) => {
      await rolledBack(async (db) => {
        const f = await fixture(db);
        const { id } = await save(null, form(f));
        await payFee(
          db,
          f,
          { assignId: id, studentId: f.s2.id, feesMasterId: f.m1 },
          reverted,
        );
        const before = await feesOf(db, id);
        expect(
          await saveFeesAssign(
            id,
            form(f, { gender: "MALE", studentIds: [f.s1.id] }),
          ),
        ).toEqual({
          ok: false,
          error: M.paymentHistory("ZZ Int Student 2", f.t1Name),
        });
        expect(await feesOf(db, id)).toEqual(before);
        expect(
          (
            await db.feesAssign.findUniqueOrThrow({
              where: { id },
              select: { gender: true },
            })
          ).gender,
        ).toBeNull();
        // Removing only fees without payment history still works.
        expect(
          await save(
            id,
            form(f, { studentIds: [f.s2.id], feesMasterIds: [f.m1] }),
          ),
        ).toEqual({ id, added: 0, removed: 3, skipped: 0 });
      });
    },
  );

  it("says another session's assign no longer exists", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const elsewhere = await db.feesAssign.create({
        data: {
          sessionId: f.otherSessionId,
          feesGroupId: f.group,
          classId: f.classId,
          sectionId: f.secA,
          createdById: f.admin,
          updatedById: f.admin,
        },
      });
      expect(await saveFeesAssign(elsewhere.id, form(f))).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await deleteFeesAssign(elsewhere.id)).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await getFeesAssignView(elsewhere.id)).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(await getFeesAssignForEdit(elsewhere.id, f.sessionId)).toBeNull();
    });
  });
});

describe("deleteFeesAssign", () => {
  it("deletes the assign and its fees", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f));
      expect(await deleteFeesAssign(id)).toEqual({ ok: true });
      expect(await assignCount(db, f)).toBe(0);
      expect(await db.studentFee.count({ where: { feesAssignId: id } })).toBe(
        0,
      );
    });
  });

  it.each([
    ["an active", false],
    ["only a reverted", true],
  ])(
    "refuses once a fee of it has %s payment, and deletes nothing",
    async (_, reverted) => {
      await rolledBack(async (db) => {
        const f = await fixture(db);
        const { id } = await save(null, form(f));
        await payFee(
          db,
          f,
          { assignId: id, studentId: f.s1.id, feesMasterId: f.m2 },
          reverted,
        );
        expect(await deleteFeesAssign(id)).toEqual({
          ok: false,
          error: M.deleteHistory,
          code: "IN_USE",
        });
        expect(await feesOf(db, id)).toHaveLength(4);
      });
    },
  );
});

describe("the Fees Master lock", () => {
  /** Fee 1's master as the edit form sends it. */
  function masterForm(f: Fixture, overrides: Record<string, string> = {}) {
    return {
      feesGroupId: String(f.group),
      feesTypeId: String(f.t1),
      dueDate: "2027-01-10",
      amount: "100.00",
      fineType: "FIXED",
      finePercentage: "",
      fineAmount: "5.00",
      status: "ACTIVE",
      ...overrides,
    };
  }

  it("refuses deleting a fees master students have, and changing its group, type or amount", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f, { feesMasterIds: [f.m1] }));
      expect(await deleteFeesMaster(f.m1)).toEqual({
        ok: false,
        error: MM.inUse,
        code: "IN_USE",
      });
      expect(
        await updateFeesMaster(f.m1, masterForm(f, { amount: "120" })),
      ).toEqual({
        ok: false,
        error: MM.locked,
        fieldErrors: { amount: MM.locked },
      });
      expect(
        await updateFeesMaster(
          f.m1,
          masterForm(f, { feesTypeId: String(f.t2) }),
        ),
      ).toMatchObject({ ok: false });
      expect(
        await db.feesMaster.findUniqueOrThrow({
          where: { id: f.m1 },
          select: { amount: true, feesTypeId: true },
        }),
      ).toMatchObject({ feesTypeId: f.t1 });
      expect(await feesOf(db, id)).toHaveLength(2);
    });
  });

  it("still saves its due date, fine and status; the students' amounts stay", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f, { feesMasterIds: [f.m1] }));
      expect(
        await updateFeesMaster(
          f.m1,
          masterForm(f, {
            dueDate: "2027-01-20",
            fineAmount: "7.50",
            status: "INACTIVE",
          }),
        ),
      ).toEqual({ ok: true, data: { id: f.m1 } });
      const saved = await db.feesMaster.findUniqueOrThrow({
        where: { id: f.m1 },
        select: { dueDate: true, fineAmount: true, status: true },
      });
      expect(saved.dueDate.toISOString().slice(0, 10)).toBe("2027-01-20");
      expect(saved.fineAmount.toFixed(2)).toBe("7.50");
      expect(saved.status).toBe("INACTIVE");
      expect(await feesOf(db, id)).toEqual(
        [
          unpaid(f.s1.id, f.m1, "100.00"),
          unpaid(f.s2.id, f.m1, "100.00"),
        ].sort(),
      );
    });
  });

  it("frees a fees master once its assign is deleted", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const { id } = await save(null, form(f, { feesMasterIds: [f.m1] }));
      expect(await deleteFeesAssign(id)).toEqual({ ok: true });
      expect(
        await updateFeesMaster(f.m1, masterForm(f, { amount: "120" })),
      ).toEqual({ ok: true, data: { id: f.m1 } });
      expect(await deleteFeesMaster(f.m1)).toEqual({ ok: true });
    });
  });
});

describe("a student's fees (Student Details ▸ Fees, the Due Fees card, S-04)", () => {
  it("keeps a student with fees: the student delete says they have records", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await save(
        null,
        form(f, { studentIds: [f.s1.id], feesMasterIds: [f.m1] }),
      );
      expect(await deleteStudent(f.s1.id)).toEqual({
        ok: false,
        error: STUDENT_MESSAGES.hasRecords,
        code: "IN_USE",
      });
      expect(await db.student.count({ where: { id: f.s1.id } })).toBe(1);
    });
  });

  // Fee 2 (45.00, 2.5 %) fell due on 10 Dec 2026, fee 1 (100.00, fixed
  // 5.00) falls due on 10 Jan 2027.
  const TODAY = "2026-12-21";
  const PAGE = { page: 1, perPage: 10 } as const;

  it("lists student 1's fees by due date with today's fine, and totals them", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await save(null, form(f, { studentIds: [f.s1.id] }));
      const fees = await studentFees(f.s1.id, f.sessionId, PAGE, TODAY);
      expect(fees.page.rows).toMatchObject([
        {
          group: f.groupName,
          type: `ZZ Int Fee 2 ${f.tag}`,
          dueDate: "10 Dec 2026",
          amount: "45.00",
          discount: "0.00",
          tax: "0.00",
          payable: "45.00",
          status: "UNPAID",
          fineType: "Percentage",
          percentage: "2.5",
          fine: "1.13",
        },
        {
          group: f.groupName,
          type: f.t1Name,
          dueDate: "10 Jan 2027",
          amount: "100.00",
          discount: "0.00",
          tax: "0.00",
          payable: "100.00",
          status: "UNPAID",
          fineType: "Fixed",
          percentage: "0",
          fine: "0.00",
        },
      ]);
      expect(fees.totals).toEqual({
        fees: 14_500,
        paid: 0,
        due: 14_613,
        discount: 0,
        fine: 113,
      });
      expect(await studentDueFees(f.s1.id, f.sessionId, TODAY)).toBe(14_613);
      // After 10 Jan 2027 fee 1 has its fixed fine too.
      expect(await studentDueFees(f.s1.id, f.sessionId, "2027-01-11")).toBe(
        15_113,
      );
    });
  });

  it("counts only the session's fees, and has none without a session", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await save(
        null,
        form(f, { studentIds: [f.s1.id], feesMasterIds: [f.m1] }),
      );
      const elsewhere = await db.feesAssign.create({
        data: {
          sessionId: f.otherSessionId,
          feesGroupId: f.group,
          classId: f.classId,
          sectionId: f.secA,
          createdById: f.admin,
          updatedById: f.admin,
        },
      });
      await db.studentFee.create({
        data: {
          feesAssignId: elsewhere.id,
          studentId: f.s1.id,
          feesMasterId: f.ofOtherSession,
          amount: "90.00",
        },
      });
      const here = await studentFees(f.s1.id, f.sessionId, PAGE, TODAY);
      expect(here.page.rows.map((row) => row.type)).toEqual([f.t1Name]);
      expect(here.totals.fees).toBe(10_000);
      const there = await studentFees(f.s1.id, f.otherSessionId, PAGE, TODAY);
      expect(there.totals.fees).toBe(9_000);
      expect(await studentFees(f.s1.id, null, PAGE, TODAY)).toEqual({
        totals: { fees: 0, paid: 0, due: 0, discount: 0, fine: 0 },
        page: { rows: [], total: 0, page: 1, perPage: 10, pageCount: 1 },
      });
      expect(await studentDueFees(f.s1.id, null, TODAY)).toBe(0);
    });
  });

  it("shows a page past the end as the last one", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await save(null, form(f, { studentIds: [f.s1.id] }));
      const fees = await studentFees(
        f.s1.id,
        f.sessionId,
        { page: 5, perPage: 10 },
        TODAY,
      );
      expect([fees.page.page, fees.page.pageCount, fees.page.total]).toEqual([
        1, 1, 2,
      ]);
      expect(fees.page.rows).toHaveLength(2);
    });
  });

  it("S-04 finds the student from the login alone: each student sees only their own", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await save(null, form(f, { studentIds: [f.s1.id] }));
      const mine = await myStudentFees(f.s1.userId, f.sessionId, PAGE, TODAY);
      expect(mine).toEqual(
        await studentFees(f.s1.id, f.sessionId, PAGE, TODAY),
      );
      // Student 2 is enrolled, with no fees: "No Data Available", $0.00.
      expect(
        await myStudentFees(f.s2.userId, f.sessionId, PAGE, TODAY),
      ).toEqual({
        totals: { fees: 0, paid: 0, due: 0, discount: 0, fine: 0 },
        page: { rows: [], total: 0, page: 1, perPage: 10, pageCount: 1 },
      });
      // No enrollment in the session (or no student at all): not enrolled.
      expect(
        await myStudentFees(f.s1.userId, f.otherSessionId, PAGE, TODAY),
      ).toBeNull();
      expect(await myStudentFees(f.admin, f.sessionId, PAGE, TODAY)).toBeNull();
    });
  });
});

describe("roles", () => {
  it("refuses a teacher and a student before reading anything", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      for (const role of ["teacher", "student"] as const) {
        current.role = role;
        await expect(saveFeesAssign(null, form(f))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(deleteFeesAssign(1)).rejects.toThrow("NEXT_REDIRECT");
      }
      current.role = "admin";
      expect(await assignCount(db, f)).toBe(0);
    });
  });
});
