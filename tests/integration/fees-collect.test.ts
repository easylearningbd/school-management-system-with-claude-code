// Fees Collect on the real database (school_test; BR-F2–BR-F4, OQ-12): the
// search, the student card and the fees details; previewFeesCollection and
// collectFees (full payments, the fine of the payment date, one fee_payment
// per fee, the fee PAID; the expected total; refusals); revertFeePayment
// (the payment marked, never deleted; the fee UNPAID and payable again);
// admins only; two Pays of the same fees at once save one payment. Every
// test but the last runs inside a transaction that is always rolled back.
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
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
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
  collectFees,
  getCollectStudentChoices,
  previewFeesCollection,
  revertFeePayment,
} = await import("@/features/fees/collect/actions");
const {
  collectFeesDetails,
  collectStudentCard,
  collectStudentChoices,
  listCollectStudents,
} = await import("@/features/fees/collect/queries");
const { FEES_COLLECT_MESSAGES: M } =
  await import("@/features/fees/collect/rules");
const { myStudentFees, studentDueFees, studentFees } =
  await import("@/features/fees/student-fees/queries");
const { todayAtSchool } = await import("@/lib/format");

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

/** The school's calendar date `days` from today: "2026-12-19". */
function schoolDay(days: number): string {
  const today = new Date(`${todayAtSchool()}T00:00:00.000Z`);
  today.setUTCDate(today.getUTCDate() + days);
  return today.toISOString().slice(0, 10);
}

const dateOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/**
 * A class-section ZZ A (in Class Setup) with students 1 and 2, who have
 * fee 1 (100.00, due tomorrow, fixed fine 5.00), fee 2 (45.00, due
 * yesterday, 2.5 %) and fee 3 (60.00, due yesterday, fixed 5.00) from one
 * fees assign; student 3 in ZZ A has no fees; student 1 also has a fee of
 * another session's assign.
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
    data: { name: `ZZ Int FC Class ${tag}` },
  });
  const secA = await db.section.create({
    data: { name: `ZZ Int FC A ${tag}` },
  });
  const setup = await db.classSetup.create({
    data: { classId: schoolClass.id },
  });
  await db.classSetupSection.create({
    data: { classSetupId: setup.id, sectionId: secA.id },
  });

  const user = (id: string, role: string, name = `ZZ Int ${id}`) =>
    db.user.create({
      data: {
        id: `zz-int-fc-${tag}-${id}`,
        name,
        email: `zz-int-fc-${tag}-${id}@school.test`,
        role,
      },
    });
  const admin = await user("a1", "admin", "ZZ Int Admin One");
  const teacher = await user("t1", "teacher");
  const guardian = await db.guardian.create({
    data: {
      name: `ZZ Int FC Guardian ${tag}`,
      phone: "+8801711111111",
      phoneDigits: `883${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });

  async function student(no: number) {
    const login = await user(`s${no}`, "student");
    const created = await db.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZC${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Collect ${no}`,
        dateOfBirth: new Date("2020-10-20"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
      },
    });
    await db.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId,
        classId: schoolClass.id,
        sectionId: secA.id,
        rollNo: no,
      },
    });
    return {
      id: created.id,
      userId: login.id,
      admissionNo: created.admissionNo,
    };
  }
  const s1 = await student(1);
  const s2 = await student(2);
  const s3 = await student(3);

  const group = await db.feesGroup.create({
    data: { name: `ZZ Int FC Group ${tag}` },
  });
  const type = (no: number) =>
    db.feesType.create({ data: { name: `ZZ Int FC Fee ${no} ${tag}` } });
  const [t1, t2, t3] = [await type(1), await type(2), await type(3)];
  const master = (data: Prisma.FeesMasterUncheckedCreateInput) =>
    db.feesMaster.create({ data, select: { id: true } });
  const m1 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t1.id,
    dueDate: dateOf(schoolDay(1)),
    amount: "100.00",
    fineType: "FIXED",
    fineAmount: "5.00",
  });
  const m2 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t2.id,
    dueDate: dateOf(schoolDay(-1)),
    amount: "45.00",
    fineType: "PERCENTAGE",
    finePercentage: "2.50",
    fineAmount: "1.13",
  });
  const m3 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t3.id,
    dueDate: dateOf(schoolDay(-1)),
    amount: "60.00",
    fineType: "FIXED",
    fineAmount: "5.00",
  });
  const mOther = await master({
    sessionId: other.id,
    feesGroupId: group.id,
    feesTypeId: t1.id,
    dueDate: dateOf(schoolDay(-30)),
    amount: "90.00",
  });

  const assign = await db.feesAssign.create({
    data: {
      sessionId,
      feesGroupId: group.id,
      classId: schoolClass.id,
      sectionId: secA.id,
      createdById: admin.id,
      updatedById: admin.id,
    },
  });
  const otherAssign = await db.feesAssign.create({
    data: {
      sessionId: other.id,
      feesGroupId: group.id,
      classId: schoolClass.id,
      sectionId: secA.id,
      createdById: admin.id,
      updatedById: admin.id,
    },
  });
  const amounts = new Map([
    [m1.id, "100.00"],
    [m2.id, "45.00"],
    [m3.id, "60.00"],
  ]);
  async function fee(
    studentId: number,
    masterId: number,
    assignId = assign.id,
  ) {
    const created = await db.studentFee.create({
      data: {
        feesAssignId: assignId,
        studentId,
        feesMasterId: masterId,
        amount: amounts.get(masterId) ?? "90.00",
      },
      select: { id: true },
    });
    return created.id;
  }
  const fees1 = {
    f1: await fee(s1.id, m1.id),
    f2: await fee(s1.id, m2.id),
    f3: await fee(s1.id, m3.id),
  };
  const fees2 = {
    f1: await fee(s2.id, m1.id),
    f2: await fee(s2.id, m2.id),
    f3: await fee(s2.id, m3.id),
  };
  const otherSessionFee = await fee(s1.id, mOther.id, otherAssign.id);

  current.role = "admin";
  current.userId = admin.id;
  return {
    tag,
    sessionId,
    otherSessionId: other.id,
    admin: admin.id,
    teacher: teacher.id,
    classId: schoolClass.id,
    className: schoolClass.name,
    secA: secA.id,
    secAName: secA.name,
    setupId: setup.id,
    guardianId: guardian.id,
    s1,
    s2,
    s3,
    groupId: group.id,
    typeIds: [t1.id, t2.id, t3.id],
    typeNames: [t1.name, t2.name, t3.name],
    masterIds: [m1.id, m2.id, m3.id, mOther.id],
    assignIds: [assign.id, otherAssign.id],
    fees1,
    fees2,
    otherSessionFee,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** collectFees' input: cash today, unless told otherwise. */
function pay(
  f: Fixture,
  ids: number[],
  expectedTotalCents: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    studentId: f.s1.id,
    studentFeeIds: ids,
    paymentDate: todayAtSchool(),
    method: "CASH",
    referenceNo: "",
    expectedTotalCents,
    ...overrides,
  };
}

async function paymentsOf(db: Db, feeIds: number[]) {
  return db.feePayment.findMany({
    where: { studentFeeId: { in: feeIds } },
    orderBy: { id: "asc" },
  });
}

async function feeState(db: Db, id: number): Promise<string> {
  const fee = await db.studentFee.findUniqueOrThrow({
    where: { id },
    select: { status: true, paidAmount: true },
  });
  return `${fee.status} ${fee.paidAmount.toFixed(2)}`;
}

describe("previewFeesCollection", () => {
  it("works out each fee's fine for the payment date (BR-F2)", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const today = await previewFeesCollection({
        studentId: f.s1.id,
        studentFeeIds: [f.fees1.f3, f.fees1.f1, f.fees1.f2],
        paymentDate: todayAtSchool(),
      });
      expect(today).toMatchObject({ ok: true });
      if (!today.ok || !today.data) throw new Error("no preview");
      // By due date: fees 2 and 3 (yesterday), then fee 1 (tomorrow).
      expect(today.data.lines.map((line) => [line.fine, line.total])).toEqual([
        ["1.13", "46.13"],
        ["5.00", "65.00"],
        ["0.00", "100.00"],
      ]);
      expect(today.data).toMatchObject({ totalCents: 21113, total: "211.13" });

      // On their due date (yesterday) fees 2 and 3 have no fine yet.
      const early = await previewFeesCollection({
        studentId: f.s1.id,
        studentFeeIds: [f.fees1.f2, f.fees1.f3],
        paymentDate: schoolDay(-1),
      });
      expect(early).toMatchObject({
        ok: true,
        data: { totalCents: 10500, total: "105.00" },
      });
    });
  });

  it("refuses a future date, another student's fee and another session's", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await previewFeesCollection({
          studentId: f.s1.id,
          studentFeeIds: [f.fees1.f1],
          paymentDate: schoolDay(1),
        }),
      ).toMatchObject({
        ok: false,
        error: M.paymentDateFuture,
        fieldErrors: { paymentDate: M.paymentDateFuture },
      });
      for (const id of [f.fees2.f1, f.otherSessionFee]) {
        expect(
          await previewFeesCollection({
            studentId: f.s1.id,
            studentFeeIds: [f.fees1.f1, id],
            paymentDate: todayAtSchool(),
          }),
        ).toEqual({ ok: false, error: M.feesGone, code: "NOT_FOUND" });
      }
    });
  });
});

describe("collectFees", () => {
  it("pays the fees in full with the fine of the payment date", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await collectFees(pay(f, [f.fees1.f2, f.fees1.f3], 11113)),
      ).toEqual({ ok: true, data: { totalCents: 11113, count: 2 } });
      const payments = await paymentsOf(db, [f.fees1.f2, f.fees1.f3]);
      expect(
        payments.map((p) => ({
          fee: p.studentFeeId,
          student: p.studentId,
          amount: p.amount.toFixed(2),
          discount: p.discount.toFixed(2),
          tax: p.tax.toFixed(2),
          fine: p.fine.toFixed(2),
          total: p.totalPaid.toFixed(2),
          method: p.paymentMethod,
          reference: p.referenceNo,
          date: p.paymentDate.toISOString().slice(0, 10),
          by: p.collectedById,
          reverted: p.revertedAt,
        })),
      ).toEqual([
        {
          fee: f.fees1.f2,
          student: f.s1.id,
          amount: "45.00",
          discount: "0.00",
          tax: "0.00",
          fine: "1.13",
          total: "46.13",
          method: "CASH",
          reference: null,
          date: todayAtSchool(),
          by: f.admin,
          reverted: null,
        },
        {
          fee: f.fees1.f3,
          student: f.s1.id,
          amount: "60.00",
          discount: "0.00",
          tax: "0.00",
          fine: "5.00",
          total: "65.00",
          method: "CASH",
          reference: null,
          date: todayAtSchool(),
          by: f.admin,
          reverted: null,
        },
      ]);
      expect(await feeState(db, f.fees1.f2)).toBe("PAID 46.13");
      expect(await feeState(db, f.fees1.f3)).toBe("PAID 65.00");
      expect(await feeState(db, f.fees1.f1)).toBe("UNPAID 0.00");
      // Student 2's fees are untouched.
      expect(await feeState(db, f.fees2.f2)).toBe("UNPAID 0.00");
    });
  });

  it("charges no fine on or before the due date, and keeps an online reference", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await collectFees(
          pay(f, [f.fees1.f1], 10000, {
            method: "ONLINE",
            referenceNo: "  TX-4OXRD7Q  ",
          }),
        ),
      ).toMatchObject({ ok: true });
      expect(
        await collectFees(
          pay(f, [f.fees1.f2, f.fees1.f3], 10500, {
            paymentDate: schoolDay(-1),
            method: "CHEQUE",
            referenceNo: "000123",
          }),
        ),
      ).toMatchObject({ ok: true });
      const payments = await paymentsOf(db, [
        f.fees1.f1,
        f.fees1.f2,
        f.fees1.f3,
      ]);
      expect(
        payments.map((p) => [
          p.fine.toFixed(2),
          p.totalPaid.toFixed(2),
          p.paymentMethod,
          p.referenceNo,
        ]),
      ).toEqual([
        ["0.00", "100.00", "ONLINE", "TX-4OXRD7Q"],
        ["0.00", "45.00", "CHEQUE", "000123"],
        ["0.00", "60.00", "CHEQUE", "000123"],
      ]);
    });
  });

  it("saves nothing when the total differs from the one the admin saw", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await collectFees(pay(f, [f.fees1.f2, f.fees1.f3], 10500)),
      ).toEqual({ ok: false, error: M.totalChanged(11113), code: "STALE" });
      expect(M.totalChanged(14613)).toBe(
        "The amounts changed (new total $146.13). Check them and pay again.",
      );
      expect(await paymentsOf(db, [f.fees1.f2, f.fees1.f3])).toEqual([]);
      expect(await feeState(db, f.fees1.f2)).toBe("UNPAID 0.00");
    });
  });

  it("checks the form: date, method and reference", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const cases: [Record<string, unknown>, Record<string, string>][] = [
        [{ paymentDate: "" }, { paymentDate: M.paymentDateRequired }],
        [{ paymentDate: schoolDay(1) }, { paymentDate: M.paymentDateFuture }],
        [{ paymentDate: "2026-02-30" }, { paymentDate: M.paymentDateInvalid }],
        [{ method: "CARD" }, { method: M.selectMethod }],
        [
          { method: "ONLINE", referenceNo: "  " },
          { referenceNo: "Transaction ID is required" },
        ],
        [{ method: "CHEQUE" }, { referenceNo: "Cheque No is required" }],
        [
          { method: "CHEQUE", referenceNo: "1".repeat(51) },
          { referenceNo: M.referenceTooLong },
        ],
        [{ studentFeeIds: [] }, { studentFeeIds: M.selectFees }],
      ];
      for (const [overrides, fieldErrors] of cases) {
        const result = await collectFees(
          pay(f, [f.fees1.f1], 10000, overrides),
        );
        expect(result).toMatchObject({ ok: false, fieldErrors });
      }
      expect(await paymentsOf(db, [f.fees1.f1])).toEqual([]);
    });
  });

  it("refuses another student's fee, another session's, a gone one and a paid one", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      for (const id of [f.fees2.f1, f.otherSessionFee, 2_000_000_000]) {
        expect(await collectFees(pay(f, [f.fees1.f1, id], 10000))).toEqual({
          ok: false,
          error: M.feesGone,
          code: "NOT_FOUND",
        });
      }
      expect(await collectFees(pay(f, [f.fees1.f1], 10000))).toMatchObject({
        ok: true,
      });
      expect(
        await collectFees(pay(f, [f.fees1.f1, f.fees1.f2], 14613)),
      ).toEqual({ ok: false, error: M.alreadyPaid, code: "NOT_FOUND" });
      expect(await paymentsOf(db, [f.fees1.f1, f.fees1.f2])).toHaveLength(1);
    });
  });
});

describe("revertFeePayment", () => {
  it("marks the payment, never deletes it, and the fee can be paid again", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await collectFees(pay(f, [f.fees1.f2], 4613));
      const [first] = await paymentsOf(db, [f.fees1.f2]);
      if (!first) throw new Error("no payment");

      expect(await revertFeePayment(first.id)).toEqual({ ok: true });
      const reverted = await db.feePayment.findUniqueOrThrow({
        where: { id: first.id },
      });
      expect(reverted.revertedAt).toBeInstanceOf(Date);
      expect(reverted.revertedById).toBe(f.admin);
      // The rest of the payment is kept as it was.
      expect(reverted.totalPaid.toFixed(2)).toBe("46.13");
      expect(await feeState(db, f.fees1.f2)).toBe("UNPAID 0.00");

      // Reverted already: nothing changes.
      expect(await revertFeePayment(first.id)).toEqual({
        ok: false,
        error: M.revertGone,
        code: "NOT_FOUND",
      });
      expect(await revertFeePayment(2_000_000_000)).toEqual({
        ok: false,
        error: M.revertGone,
        code: "NOT_FOUND",
      });

      // Paid again: a second payment row; the first stays reverted.
      expect(await collectFees(pay(f, [f.fees1.f2], 4613))).toMatchObject({
        ok: true,
      });
      const payments = await paymentsOf(db, [f.fees1.f2]);
      expect(payments).toHaveLength(2);
      expect(payments.map((p) => p.revertedAt === null)).toEqual([false, true]);
      expect(await feeState(db, f.fees1.f2)).toBe("PAID 46.13");

      // The details table offers the active payment for Revert.
      const details = await collectFeesDetails(f.s1.id, f.sessionId, {});
      expect(details.rows.find((row) => row.id === f.fees1.f2)).toMatchObject({
        status: "PAID",
        collectable: false,
        paymentId: payments[1]?.id,
        paymentTotalCents: 4613,
      });
    });
  });

  it("refuses a payment of another session's fee", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const payment = await db.feePayment.create({
        data: {
          studentFeeId: f.otherSessionFee,
          studentId: f.s1.id,
          amount: "90.00",
          discount: 0,
          tax: 0,
          fine: 0,
          totalPaid: "90.00",
          paymentMethod: "CASH",
          paymentDate: dateOf(schoolDay(-2)),
          collectedById: f.admin,
        },
      });
      expect(await revertFeePayment(payment.id)).toEqual({
        ok: false,
        error: M.revertNotHere,
        code: "NOT_FOUND",
      });
      expect(
        (await db.feePayment.findUniqueOrThrow({ where: { id: payment.id } }))
          .revertedAt,
      ).toBeNull();
    });
  });
});

describe("admins only", () => {
  it.each(["teacher", "student"] as const)(
    "refuses a %s every action, and writes nothing",
    async (role) => {
      await rolledBack(async (db) => {
        const f = await fixture(db);
        await collectFees(pay(f, [f.fees1.f1], 10000));
        const [payment] = await paymentsOf(db, [f.fees1.f1]);
        current.role = role;
        current.userId = role === "teacher" ? f.teacher : f.s1.userId;
        await expect(
          previewFeesCollection({
            studentId: f.s1.id,
            studentFeeIds: [f.fees1.f2],
            paymentDate: todayAtSchool(),
          }),
        ).rejects.toThrow("NEXT_REDIRECT");
        await expect(collectFees(pay(f, [f.fees1.f2], 4613))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(revertFeePayment(payment?.id)).rejects.toThrow(
          "NEXT_REDIRECT",
        );
        await expect(
          getCollectStudentChoices({ classId: f.classId, sectionId: f.secA }),
        ).rejects.toThrow("NEXT_REDIRECT");
        expect(await feeState(db, f.fees1.f2)).toBe("UNPAID 0.00");
        expect(await feeState(db, f.fees1.f1)).toBe("PAID 100.00");
      });
    },
  );
});

describe("the search and the details", () => {
  it("lists only students with fees in the session, by class-section, name or admission no", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const names = async (params: Record<string, string>) =>
        (await listCollectStudents(params, f.sessionId))?.rows.map(
          (row) => row.name,
        );
      expect(await listCollectStudents({}, f.sessionId)).toBeNull();
      expect(
        await names({
          class: String(f.classId),
          section: String(f.secA),
          student: "",
          name: "",
        }),
      ).toEqual(["ZZ Int Collect 1", "ZZ Int Collect 2"]);
      expect(await names({ name: f.s2.admissionNo })).toEqual([
        "ZZ Int Collect 2",
      ]);
      expect(await names({ name: f.s3.admissionNo })).toEqual([]);
      expect(
        await names({ class: String(f.classId), student: String(f.s1.id) }),
      ).toEqual(["ZZ Int Collect 1"]);
      const list = await listCollectStudents(
        { name: f.s1.admissionNo },
        f.sessionId,
      );
      expect(list?.rows[0]).toEqual({
        id: f.s1.id,
        name: "ZZ Int Collect 1",
        admissionNo: f.s1.admissionNo,
        classSection: `${f.className} (${f.secAName})`,
        guardianName: `ZZ Int FC Guardian ${f.tag}`,
        mobile: "+8801711111111",
      });
      expect(
        await collectStudentChoices(f.sessionId, f.classId, f.secA),
      ).toEqual([
        { id: f.s1.id, label: `ZZ Int Collect 1 (${f.s1.admissionNo})` },
        { id: f.s2.id, label: `ZZ Int Collect 2 (${f.s2.admissionNo})` },
      ]);
    });
  });

  it("shows the student's card and fees, searchable, with only unpaid ones collectable", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(await collectStudentCard(f.s1.id, f.sessionId)).toEqual({
        id: f.s1.id,
        name: "ZZ Int Collect 1",
        admissionNo: f.s1.admissionNo,
        className: f.className,
        sectionName: f.secAName,
        rollNo: "1",
        guardianName: `ZZ Int FC Guardian ${f.tag}`,
        dateOfBirth: "20 Oct 2020",
        mobile: "+8801711111111",
      });
      expect(await collectStudentCard(2_000_000_000, f.sessionId)).toBeNull();

      await collectFees(pay(f, [f.fees1.f3], 6500));
      const details = await collectFeesDetails(
        f.s1.id,
        f.sessionId,
        {},
        todayAtSchool(),
      );
      expect(details).toMatchObject({ total: 3, perPage: 100, page: 1 });
      expect(
        details.rows.map((row) => [
          row.type,
          row.status,
          row.fine,
          row.collectable,
        ]),
      ).toEqual([
        [f.typeNames[1], "UNPAID", "1.13", true],
        [f.typeNames[2], "PAID", "5.00", false],
        [f.typeNames[0], "UNPAID", "0.00", true],
      ]);
      const searched = await collectFeesDetails(f.s1.id, f.sessionId, {
        q: `fee 2 ${f.tag}`,
      });
      expect(searched.rows.map((row) => row.id)).toEqual([f.fees1.f2]);
    });
  });

  it("Student Details ▸ Fees and S-04: a paid fee keeps its saved fine, an unpaid one shows today's", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      // Fee 3 paid on its due date (yesterday): no fine, though it is overdue
      // today; fee 2 unpaid: today's 2.5 %.
      expect(
        await collectFees(
          pay(f, [f.fees1.f3], 6000, { paymentDate: schoolDay(-1) }),
        ),
      ).toMatchObject({ ok: true });
      const today = todayAtSchool();
      const fees = await studentFees(
        f.s1.id,
        f.sessionId,
        { page: 1, perPage: 10 },
        today,
      );
      expect(
        fees.page.rows.map((row) => [
          row.type,
          row.status,
          row.fine,
          row.hasFine,
          row.payment,
        ]),
      ).toEqual([
        [f.typeNames[1], "UNPAID", "1.13", true, null],
        [
          f.typeNames[2],
          "PAID",
          "0.00",
          false,
          { details: "Cash", reference: "Cash" },
        ],
        [f.typeNames[0], "UNPAID", "0.00", false, null],
      ]);
      expect(fees.totals).toEqual({
        fees: 20500,
        discount: 0,
        fine: 113,
        paid: 6000,
        due: 14613,
      });
      // The Due Fees card is the tab's Total Due.
      expect(await studentDueFees(f.s1.id, f.sessionId, today)).toBe(14613);
      // S-04 is the same view, found from the student's own login.
      expect(
        await myStudentFees(
          f.s1.userId,
          f.sessionId,
          { page: 1, perPage: 10 },
          today,
        ),
      ).toEqual(fees);
    });
  });

  it("S-04 Details: an online payment shows its reference cut, the whole one for the hover; a reverted one shows none", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(
        await collectFees(
          pay(f, [f.fees1.f3], 6500, {
            method: "ONLINE",
            referenceNo: "XT4OXRD7KQ29",
          }),
        ),
      ).toMatchObject({ ok: true });
      expect(
        await collectFees(
          pay(f, [f.fees1.f1], 10000, {
            method: "CHEQUE",
            referenceNo: "CHQ-42",
          }),
        ),
      ).toMatchObject({ ok: true });
      const [cheque] = await paymentsOf(db, [f.fees1.f1]);
      await revertFeePayment(cheque?.id);
      const fees = await myStudentFees(
        f.s1.userId,
        f.sessionId,
        { page: 1, perPage: 10 },
        todayAtSchool(),
      );
      if (!fees) throw new Error("ZZ student 1 is enrolled in the fixture");
      expect(
        fees.page.rows.map((row) => [
          row.type,
          row.status,
          row.fine,
          row.hasFine,
          row.payment,
        ]),
      ).toEqual([
        [f.typeNames[1], "UNPAID", "1.13", true, null],
        [
          f.typeNames[2],
          "PAID",
          "5.00",
          true,
          {
            details: "Online Payment #XT4OXRD7…",
            reference: "Online Payment #XT4OXRD7KQ29",
          },
        ],
        [f.typeNames[0], "UNPAID", "0.00", false, null],
      ]);
    });
  });

  it("keeps Total Fees − Discount + Tax + Fine = Paid + Due after payments", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await collectFees(pay(f, [f.fees1.f3], 6500));
      await collectFees(pay(f, [f.fees1.f1], 10000));
      const [payment] = await paymentsOf(db, [f.fees1.f1]);
      await revertFeePayment(payment?.id);
      const { totals } = await studentFees(
        f.s1.id,
        f.sessionId,
        { page: 1, perPage: 10 },
        todayAtSchool(),
      );
      expect(totals).toEqual({
        fees: 20500,
        discount: 0,
        fine: 613,
        paid: 6500,
        due: 14613,
      });
      expect(totals.fees - totals.discount + totals.fine).toBe(
        totals.paid + totals.due,
      );
    });
  });
});

/** Deletes exactly the records a committed fixture made, newest first. */
async function removeFixture(f: Fixture): Promise<void> {
  const students = [f.s1.id, f.s2.id, f.s3.id];
  // This test's own payments in school_test: the app never deletes one.
  await prisma.feePayment.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.studentFee.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.feesAssign.deleteMany({ where: { id: { in: f.assignIds } } });
  await prisma.feesMaster.deleteMany({ where: { id: { in: f.masterIds } } });
  await prisma.feesType.deleteMany({ where: { id: { in: f.typeIds } } });
  await prisma.feesGroup.deleteMany({ where: { id: f.groupId } });
  await prisma.studentEnrollment.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.student.deleteMany({ where: { id: { in: students } } });
  await prisma.guardian.deleteMany({ where: { id: f.guardianId } });
  await prisma.user.deleteMany({
    where: {
      id: {
        in: [f.admin, f.teacher, f.s1.userId, f.s2.userId, f.s3.userId],
      },
    },
  });
  await prisma.classSetupSection.deleteMany({
    where: { classSetupId: f.setupId },
  });
  await prisma.classSetup.deleteMany({ where: { id: f.setupId } });
  await prisma.section.deleteMany({ where: { id: f.secA } });
  await prisma.schoolClass.deleteMany({ where: { id: f.classId } });
  await prisma.academicSession.deleteMany({
    where: { id: f.otherSessionId },
  });
}

describe("two Pays of the same fees at once (a double click)", () => {
  it("saves exactly one payment per fee", async () => {
    const f = await prisma.$transaction((tx) => fixture(tx), {
      timeout: 30_000,
    });
    try {
      const input = pay(f, [f.fees1.f2, f.fees1.f3], 11113);
      const results = await Promise.all([
        collectFees(input),
        collectFees(input),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toEqual({
        ok: false,
        error: M.alreadyPaid,
        code: "NOT_FOUND",
      });
      expect(
        await prisma.feePayment.count({
          where: { studentFeeId: { in: [f.fees1.f2, f.fees1.f3] } },
        }),
      ).toBe(2);
    } finally {
      await removeFixture(f);
    }
  });
});
