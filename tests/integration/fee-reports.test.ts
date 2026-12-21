// The admin fee reports on the real database (school_test): A-60 Due Fees
// (BR-F5: the working session's unpaid fees due before today, today's
// fine, the class of the fees assign) and A-61 Fees Collection (active
// payments in a date range, from any session). Every test runs inside a
// transaction that is always rolled back. The reports only read.
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import type { DueFeesSearch } from "@/features/reports/due-fees/schemas";

const current = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  // The transaction's client while a test runs, the real one otherwise.
  const prisma = new Proxy(real.prisma, {
    get(target, key) {
      const client: object = current.tx ?? target;
      const value: unknown = Reflect.get(client, key);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
  return { prisma };
});

const { prisma } = await import("@/lib/db");
const { dueFeesTypeChoices, getDueFeesReport } =
  await import("@/features/reports/due-fees/queries");
const { getFeesCollectionReport } =
  await import("@/features/reports/fees-collection/queries");
const { studentDueFees } = await import("@/features/fees/student-fees/queries");
const { todayAtSchool } = await import("@/lib/format");

class Rollback extends Error {}

/** Runs `work` in a transaction the reports read through, and undoes it all. */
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

const TODAY = todayAtSchool();

/** The school's calendar date `days` from today: "2026-12-19". */
function schoolDay(days: number): string {
  const day = new Date(`${TODAY}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

const dateOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/**
 * Class 1 (sections A and B) and class 2 (section A2), students 1 (1 A),
 * 2 (1 B) and 3 (2 A2), and in the working session the fees masters
 * T1 100.00 due yesterday (fixed 5.00), T2 45.00 due today (2.5 %), T3
 * 60.00 due 10 days ago (2.5 %) and T4 30.00 due 10 days ago (no fine):
 *  - student 1: T1 unpaid, T2 unpaid (due today), T3 paid in cash 5 days
 *    ago (fine 1.50), T4 unpaid with 5.00 discount and 2.50 tax; and a fee
 *    of another session's assign (class 1 A), paid by cheque 2 days ago;
 *  - student 2: T1 unpaid, T2 paid in cash yesterday, T3 unpaid again
 *    after a cheque payment 4 days ago was reverted;
 *  - student 3: T1 unpaid, T2 paid online 10 days ago, T4 paid in cash 11
 *    days ago.
 */
async function fixture(db: Db) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await db.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const sessionId = session.id;
  const other = await db.academicSession.create({
    data: { name: `ZZ${tag}`.slice(0, 20) },
  });

  const schoolClass = (name: string) =>
    db.schoolClass.create({ data: { name: `ZZ Int FR ${name} ${tag}` } });
  const section = (name: string) =>
    db.section.create({ data: { name: `ZZ Int FR ${name} ${tag}` } });
  const c1 = await schoolClass("Class 1");
  const c2 = await schoolClass("Class 2");
  const secA = await section("A");
  const secB = await section("B");
  const secA2 = await section("A2");
  for (const [classId, sectionIds] of [
    [c1.id, [secA.id, secB.id]],
    [c2.id, [secA2.id]],
  ] as const) {
    const setup = await db.classSetup.create({ data: { classId } });
    for (const sectionId of sectionIds) {
      await db.classSetupSection.create({
        data: { classSetupId: setup.id, sectionId },
      });
    }
  }

  const user = (id: string, role: string) =>
    db.user.create({
      data: {
        id: `zz-int-fr-${tag}-${id}`,
        name: `ZZ Int ${id}`,
        email: `zz-int-fr-${tag}-${id}@school.test`,
        role,
      },
    });
  const admin = await user("a1", "admin");
  const guardian = await db.guardian.create({
    data: {
      name: `ZZ Int FR Guardian ${tag}`,
      phone: "+8801711111111",
      phoneDigits: `884${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });

  async function student(no: number, classId: number, sectionId: number) {
    const login = await user(`s${no}`, "student");
    const created = await db.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZR${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Report ${no}`,
        dateOfBirth: new Date("2020-10-20"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
      },
    });
    await db.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId,
        classId,
        sectionId,
        rollNo: no,
      },
    });
    return { id: created.id, admissionNo: created.admissionNo };
  }
  const s1 = await student(1, c1.id, secA.id);
  const s2 = await student(2, c1.id, secB.id);
  const s3 = await student(3, c2.id, secA2.id);

  const group = await db.feesGroup.create({
    data: { name: `ZZ Int FR Group ${tag}` },
  });
  const type = (no: number) =>
    db.feesType.create({ data: { name: `ZZ Int FR Fee ${no} ${tag}` } });
  const types = [await type(1), await type(2), await type(3), await type(4)];
  const [t1, t2, t3, t4] = types.map((t) => t.id) as [
    number,
    number,
    number,
    number,
  ];
  const master = (data: Prisma.FeesMasterUncheckedCreateInput) =>
    db.feesMaster.create({ data, select: { id: true } });
  const m1 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t1,
    dueDate: dateOf(schoolDay(-1)),
    amount: "100.00",
    fineType: "FIXED",
    fineAmount: "5.00",
  });
  const m2 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t2,
    dueDate: dateOf(TODAY),
    amount: "45.00",
    fineType: "PERCENTAGE",
    finePercentage: "2.50",
    fineAmount: "1.13",
  });
  const m3 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t3,
    dueDate: dateOf(schoolDay(-10)),
    amount: "60.00",
    fineType: "PERCENTAGE",
    finePercentage: "2.50",
    fineAmount: "1.50",
  });
  const m4 = await master({
    sessionId,
    feesGroupId: group.id,
    feesTypeId: t4,
    dueDate: dateOf(schoolDay(-10)),
    amount: "30.00",
  });
  const mOther = await master({
    sessionId: other.id,
    feesGroupId: group.id,
    feesTypeId: t1,
    dueDate: dateOf(schoolDay(-30)),
    amount: "90.00",
  });

  const assign = async (
    sessionOf: number,
    classId: number,
    sectionId: number,
  ) =>
    (
      await db.feesAssign.create({
        data: {
          sessionId: sessionOf,
          feesGroupId: group.id,
          classId,
          sectionId,
          createdById: admin.id,
          updatedById: admin.id,
        },
      })
    ).id;
  const a1A = await assign(sessionId, c1.id, secA.id);
  const a1B = await assign(sessionId, c1.id, secB.id);
  const a2 = await assign(sessionId, c2.id, secA2.id);
  const aOther = await assign(other.id, c1.id, secA.id);

  async function fee(
    studentId: number,
    feesAssignId: number,
    masterId: number,
    amount: string,
    extra: Partial<Prisma.StudentFeeUncheckedCreateInput> = {},
  ) {
    const created = await db.studentFee.create({
      data: {
        feesAssignId,
        studentId,
        feesMasterId: masterId,
        amount,
        ...extra,
      },
      select: { id: true },
    });
    return created.id;
  }
  type Payment = {
    method: "CASH" | "ONLINE" | "CHEQUE";
    reference?: string;
    date: string;
    amount: string;
    fine: string;
    total: string;
    reverted?: boolean;
  };
  async function pay(feeId: number, studentId: number, p: Payment) {
    const created = await db.feePayment.create({
      data: {
        studentFeeId: feeId,
        studentId,
        amount: p.amount,
        discount: "0.00",
        tax: "0.00",
        fine: p.fine,
        totalPaid: p.total,
        paymentMethod: p.method,
        referenceNo: p.reference ?? null,
        paymentDate: dateOf(p.date),
        collectedById: admin.id,
        revertedAt: p.reverted ? new Date() : null,
        revertedById: p.reverted ? admin.id : null,
      },
      select: { id: true },
    });
    return created.id;
  }

  const f11 = await fee(s1.id, a1A, m1.id, "100.00");
  const f12 = await fee(s1.id, a1A, m2.id, "45.00");
  const f13 = await fee(s1.id, a1A, m3.id, "60.00", {
    status: "PAID",
    paidAmount: "61.50",
  });
  const f14 = await fee(s1.id, a1A, m4.id, "30.00", {
    discount: "5.00",
    taxAmount: "2.50",
  });
  const f1Other = await fee(s1.id, aOther, mOther.id, "90.00", {
    status: "PAID",
    paidAmount: "90.00",
  });
  const f21 = await fee(s2.id, a1B, m1.id, "100.00");
  const f22 = await fee(s2.id, a1B, m2.id, "45.00", {
    status: "PAID",
    paidAmount: "45.00",
  });
  const f23 = await fee(s2.id, a1B, m3.id, "60.00");
  const f31 = await fee(s3.id, a2, m1.id, "100.00");
  const f32 = await fee(s3.id, a2, m2.id, "45.00", {
    status: "PAID",
    paidAmount: "45.00",
  });
  const f34 = await fee(s3.id, a2, m4.id, "30.00", {
    status: "PAID",
    paidAmount: "30.00",
  });

  const payments = {
    s1Cash: await pay(f13, s1.id, {
      method: "CASH",
      date: schoolDay(-5),
      amount: "60.00",
      fine: "1.50",
      total: "61.50",
    }),
    s1OtherCheque: await pay(f1Other, s1.id, {
      method: "CHEQUE",
      reference: "CHQ-0099",
      date: schoolDay(-2),
      amount: "90.00",
      fine: "0.00",
      total: "90.00",
    }),
    s2Yesterday: await pay(f22, s2.id, {
      method: "CASH",
      date: schoolDay(-1),
      amount: "45.00",
      fine: "0.00",
      total: "45.00",
    }),
    s2Reverted: await pay(f23, s2.id, {
      method: "CHEQUE",
      reference: "CHQ-0042",
      date: schoolDay(-4),
      amount: "60.00",
      fine: "1.50",
      total: "61.50",
      reverted: true,
    }),
    s3Online: await pay(f32, s3.id, {
      method: "ONLINE",
      reference: "TX-ZZ-REPORT-0001",
      date: schoolDay(-10),
      amount: "45.00",
      fine: "0.00",
      total: "45.00",
    }),
    s3Before: await pay(f34, s3.id, {
      method: "CASH",
      date: schoolDay(-11),
      amount: "30.00",
      fine: "0.00",
      total: "30.00",
    }),
  };

  return {
    tag,
    sessionId,
    c1: { id: c1.id, name: c1.name },
    c2: { id: c2.id, name: c2.name },
    secA: { id: secA.id, name: secA.name },
    secB: { id: secB.id, name: secB.name },
    secA2: { id: secA2.id, name: secA2.name },
    s1,
    s2,
    s3,
    types: { t1, t2, t3, t4 },
    typeNames: types.map((t) => t.name),
    fees: { f11, f12, f13, f14, f1Other, f21, f22, f23, f31, f32, f34 },
    payments,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

const NONE: DueFeesSearch = { classId: null, sectionId: null, typeId: null };

/** The report's rows of this fixture's students, as compared here. */
function mine<T extends { admissionNo: string }>(f: Fixture, rows: T[]): T[] {
  return rows.filter((row) => row.admissionNo.startsWith(`ZZR${f.tag}`));
}

describe("A-60 Due Fees (BR-F5)", () => {
  it("lists the unpaid fees due before today, by class, section, student and due date, with today's fine", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const report = await getDueFeesReport(f.sessionId, NONE, TODAY);
      const name = (n: number) => `ZZ Int Report ${n}`;
      const [type1, , type3, type4] = f.typeNames;
      const c1A = `${f.c1.name} (${f.secA.name})`;
      const c1B = `${f.c1.name} (${f.secB.name})`;
      const c2 = `${f.c2.name} (${f.secA2.name})`;
      // Not: student 1's T2 (due today), T3 (paid), the other session's
      // fee; student 2's T2 (paid); student 3's T2 and T4 (paid).
      expect(mine(f, report.rows)).toEqual([
        {
          id: f.fees.f14,
          name: name(1),
          admissionNo: f.s1.admissionNo,
          classSection: c1A,
          feesType: type4,
          amount: "27.50",
          fine: null,
        },
        {
          id: f.fees.f11,
          name: name(1),
          admissionNo: f.s1.admissionNo,
          classSection: c1A,
          feesType: type1,
          amount: "100.00",
          fine: "5.00",
        },
        {
          // Unpaid again: its payment was reverted.
          id: f.fees.f23,
          name: name(2),
          admissionNo: f.s2.admissionNo,
          classSection: c1B,
          feesType: type3,
          amount: "60.00",
          fine: "1.50",
        },
        {
          id: f.fees.f21,
          name: name(2),
          admissionNo: f.s2.admissionNo,
          classSection: c1B,
          feesType: type1,
          amount: "100.00",
          fine: "5.00",
        },
        {
          id: f.fees.f31,
          name: name(3),
          admissionNo: f.s3.admissionNo,
          classSection: c2,
          feesType: type1,
          amount: "100.00",
          fine: "5.00",
        },
      ]);
    });
  });

  it("includes a fee due yesterday and leaves out one due today, and a paid one", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const ids = (await getDueFeesReport(f.sessionId, NONE, TODAY)).rows.map(
        (row) => row.id,
      );
      expect(ids).toContain(f.fees.f11);
      expect(ids).not.toContain(f.fees.f12);
      expect(ids).not.toContain(f.fees.f13);
      // Tomorrow the T2 fee is due too, with its 2.5 % fine.
      const tomorrow = await getDueFeesReport(
        f.sessionId,
        { ...NONE, classId: f.c1.id, sectionId: f.secA.id },
        schoolDay(1),
      );
      expect(tomorrow.rows.find((row) => row.id === f.fees.f12)).toMatchObject({
        amount: "45.00",
        fine: "1.13",
      });
    });
  });

  it("filters by class (all its sections), class and section, and fees type, and adds up the totals", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const run = (search: Partial<DueFeesSearch>) =>
        getDueFeesReport(f.sessionId, { ...NONE, ...search }, TODAY);

      const class1 = await run({ classId: f.c1.id });
      expect(class1.rows.map((row) => row.id)).toEqual([
        f.fees.f14,
        f.fees.f11,
        f.fees.f23,
        f.fees.f21,
      ]);
      expect(class1.totals).toEqual({
        amount: "287.50",
        fine: "11.50",
        due: "299.00",
      });

      const class1A = await run({ classId: f.c1.id, sectionId: f.secA.id });
      expect(class1A.rows.map((row) => row.id)).toEqual([
        f.fees.f14,
        f.fees.f11,
      ]);
      expect(class1A.cents).toEqual({ amount: 12750, fine: 500, due: 13250 });

      const type1 = await run({ classId: f.c1.id, typeId: f.types.t1 });
      expect(type1.rows.map((row) => row.id)).toEqual([f.fees.f11, f.fees.f21]);
      expect(type1.totals).toEqual({
        amount: "200.00",
        fine: "10.00",
        due: "210.00",
      });

      const type1Only = await run({ typeId: f.types.t1 });
      expect(mine(f, type1Only.rows).map((row) => row.id)).toEqual([
        f.fees.f11,
        f.fees.f21,
        f.fees.f31,
      ]);

      const class2 = await run({ classId: f.c2.id, sectionId: f.secA2.id });
      expect(class2.rows.map((row) => row.id)).toEqual([f.fees.f31]);

      const nothing = await run({ classId: f.c2.id, typeId: f.types.t3 });
      expect(nothing).toEqual({
        rows: [],
        totals: { amount: "0.00", fine: "0.00", due: "0.00" },
        cents: { amount: 0, fine: 0, due: 0 },
      });
    });
  });

  it("keeps the class of the fees assign after the student's enrollment changes", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      // Student 1 moves to class 2 A2 (the test database only, rolled back).
      await tx.studentEnrollment.updateMany({
        where: { studentId: f.s1.id, sessionId: f.sessionId },
        data: { classId: f.c2.id, sectionId: f.secA2.id },
      });
      const class1A = await getDueFeesReport(
        f.sessionId,
        { ...NONE, classId: f.c1.id, sectionId: f.secA.id },
        TODAY,
      );
      expect(class1A.rows.map((row) => [row.id, row.classSection])).toEqual([
        [f.fees.f14, `${f.c1.name} (${f.secA.name})`],
        [f.fees.f11, `${f.c1.name} (${f.secA.name})`],
      ]);
      const class2 = await getDueFeesReport(
        f.sessionId,
        { ...NONE, classId: f.c2.id },
        TODAY,
      );
      expect(class2.rows.map((row) => row.id)).toEqual([f.fees.f31]);
    });
  });

  it("matches Student Details ▸ Fees: Total Due less the fees not due yet", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const due = async (sectionId: number) =>
        (
          await getDueFeesReport(
            f.sessionId,
            { ...NONE, classId: f.c1.id, sectionId },
            TODAY,
          )
        ).cents.due;
      // Student 2 owes only overdue fees: the same total.
      expect(await due(f.secB.id)).toBe(
        await studentDueFees(f.s2.id, f.sessionId, TODAY),
      );
      // Student 1 also owes T2, due today (45.00, no fine yet).
      expect(await due(f.secA.id)).toBe(
        (await studentDueFees(f.s1.id, f.sessionId, TODAY)) - 4500,
      );
    });
  });

  it("offers the fees types with a fees master in the session", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const choices = await dueFeesTypeChoices(f.sessionId);
      const ids = choices.map((choice) => choice.id);
      // By name: Fee 1, 2, 3, 4.
      const at = Object.values(f.types).map((id) => ids.indexOf(id));
      expect(at.every((index) => index >= 0)).toBe(true);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      // A type with a master only in another session isn't offered.
      const lone = await tx.feesType.create({
        data: { name: `ZZ Int FR Lone ${f.tag}` },
      });
      const otherSession = await tx.academicSession.findFirst({
        where: { name: `ZZ${f.tag}`.slice(0, 20) },
        select: { id: true },
      });
      if (!otherSession) throw new Error("no other session");
      const group = await tx.feesGroup.findFirst({
        where: { name: `ZZ Int FR Group ${f.tag}` },
        select: { id: true },
      });
      if (!group) throw new Error("no group");
      await tx.feesMaster.create({
        data: {
          sessionId: otherSession.id,
          feesGroupId: group.id,
          feesTypeId: lone.id,
          dueDate: dateOf(TODAY),
          amount: "10.00",
        },
      });
      expect(
        (await dueFeesTypeChoices(f.sessionId)).map((choice) => choice.id),
      ).not.toContain(lone.id);
    });
  });

  it("changes no data", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const snapshot = () =>
        tx.studentFee.findMany({
          where: { student: { admissionNo: { startsWith: `ZZR${f.tag}` } } },
          orderBy: { id: "asc" },
        });
      const before = await snapshot();
      await getDueFeesReport(f.sessionId, NONE, TODAY);
      expect(await snapshot()).toEqual(before);
    });
  });
});

describe("A-61 Fees Collection", () => {
  /** The fixture's range: 10 days ago to 2 days ago. */
  const RANGE = { from: schoolDay(-10), to: schoolDay(-2) };
  const ALL_CLASSES = { classId: null, sectionId: null };

  it("lists the active payments of the range, both days included, newest first, from any session", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const report = await getFeesCollectionReport({
        ...ALL_CLASSES,
        ...RANGE,
      });
      const [, type2, type3] = f.typeNames;
      const [type1] = f.typeNames;
      const day = (days: number) => {
        const iso = schoolDay(days);
        const [year, month, date] = iso.split("-");
        const months = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ];
        return `${date} ${months[Number(month) - 1]} ${year}`;
      };
      // Not: student 2's reverted cheque (4 days ago), student 2's cash of
      // yesterday and student 3's of 11 days ago (outside the range).
      expect(mine(f, report.rows)).toEqual([
        {
          // Another session's fee: still collected in the range.
          id: f.payments.s1OtherCheque,
          paymentDate: day(-2),
          name: "ZZ Int Report 1",
          admissionNo: f.s1.admissionNo,
          classSection: `${f.c1.name} (${f.secA.name})`,
          feesType: type1,
          method: "Cheque",
          reference: "CHQ-0099",
          amount: "90.00",
          fine: "0.00",
          total: "90.00",
        },
        {
          id: f.payments.s1Cash,
          paymentDate: day(-5),
          name: "ZZ Int Report 1",
          admissionNo: f.s1.admissionNo,
          classSection: `${f.c1.name} (${f.secA.name})`,
          feesType: type3,
          method: "Cash",
          reference: "—",
          amount: "60.00",
          fine: "1.50",
          total: "61.50",
        },
        {
          id: f.payments.s3Online,
          paymentDate: day(-10),
          name: "ZZ Int Report 3",
          admissionNo: f.s3.admissionNo,
          classSection: `${f.c2.name} (${f.secA2.name})`,
          feesType: type2,
          method: "Online Payment",
          reference: "TX-ZZ-REPORT-0001",
          amount: "45.00",
          fine: "0.00",
          total: "45.00",
        },
      ]);
      const ids = report.rows.map((row) => row.id);
      expect(ids).not.toContain(f.payments.s2Reverted);
      expect(ids).not.toContain(f.payments.s2Yesterday);
      expect(ids).not.toContain(f.payments.s3Before);
    });
  });

  it("filters by the class and section of the fee's assign, with the totals and the methods", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const class1 = await getFeesCollectionReport({
        classId: f.c1.id,
        sectionId: null,
        ...RANGE,
      });
      expect(class1.rows.map((row) => row.id)).toEqual([
        f.payments.s1OtherCheque,
        f.payments.s1Cash,
      ]);
      expect(class1.totals).toEqual({
        amount: "150.00",
        fine: "1.50",
        total: "151.50",
      });
      expect(class1.byMethod).toEqual([
        { method: "Cash", count: 1, total: "61.50" },
        { method: "Online Payment", count: 0, total: "0.00" },
        { method: "Cheque", count: 1, total: "90.00" },
      ]);
      expect(class1.cents.total).toBe(
        class1.cents.byMethod.reduce((sum, line) => sum + line.total, 0),
      );

      // Class 1 B: student 2's only payment in the range was reverted.
      const class1B = await getFeesCollectionReport({
        classId: f.c1.id,
        sectionId: f.secB.id,
        ...RANGE,
      });
      expect(class1B.rows).toEqual([]);
      expect(class1B.totals).toEqual({
        amount: "0.00",
        fine: "0.00",
        total: "0.00",
      });
      expect(class1B.byMethod.map((line) => [line.count, line.total])).toEqual([
        [0, "0.00"],
        [0, "0.00"],
        [0, "0.00"],
      ]);
    });
  });

  it("includes both ends of the range and nothing outside it", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const class2 = (from: number, to: number) =>
        getFeesCollectionReport({
          classId: f.c2.id,
          sectionId: f.secA2.id,
          from: schoolDay(from),
          to: schoolDay(to),
        });
      // Student 3 paid online 10 days ago and in cash 11 days ago.
      expect((await class2(-10, -10)).rows.map((row) => row.id)).toEqual([
        f.payments.s3Online,
      ]);
      expect((await class2(-11, -10)).rows.map((row) => row.id)).toEqual([
        f.payments.s3Online,
        f.payments.s3Before,
      ]);
      expect((await class2(-9, 0)).rows).toEqual([]);
      const class1 = await getFeesCollectionReport({
        classId: f.c1.id,
        sectionId: null,
        from: schoolDay(-9),
        to: schoolDay(-3),
      });
      expect(class1.rows.map((row) => row.id)).toEqual([f.payments.s1Cash]);
      // Yesterday's cash payment of student 2 is in a range that reaches it.
      const withYesterday = await getFeesCollectionReport({
        classId: f.c1.id,
        sectionId: f.secB.id,
        from: schoolDay(-1),
        to: TODAY,
      });
      expect(withYesterday.rows.map((row) => row.id)).toEqual([
        f.payments.s2Yesterday,
      ]);
    });
  });

  it("keeps the class of the fees assign after the student's enrollment changes", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await tx.studentEnrollment.updateMany({
        where: { studentId: f.s1.id, sessionId: f.sessionId },
        data: { classId: f.c2.id, sectionId: f.secA2.id },
      });
      const class1 = await getFeesCollectionReport({
        classId: f.c1.id,
        sectionId: f.secA.id,
        ...RANGE,
      });
      expect(class1.rows.map((row) => [row.id, row.classSection])).toEqual([
        [f.payments.s1OtherCheque, `${f.c1.name} (${f.secA.name})`],
        [f.payments.s1Cash, `${f.c1.name} (${f.secA.name})`],
      ]);
      const class2 = await getFeesCollectionReport({
        classId: f.c2.id,
        sectionId: null,
        ...RANGE,
      });
      expect(class2.rows.map((row) => row.id)).toEqual([f.payments.s3Online]);
    });
  });

  it("changes no data", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const snapshot = () =>
        tx.feePayment.findMany({
          where: { student: { admissionNo: { startsWith: `ZZR${f.tag}` } } },
          orderBy: { id: "asc" },
        });
      const before = await snapshot();
      await getFeesCollectionReport({ ...ALL_CLASSES, ...RANGE });
      expect(await snapshot()).toEqual(before);
    });
  });
});
