// The attendance save actions and the entry grid's reads on the real
// database (school_test; BR-T1-BR-T4, OQ-21, OQ-39): a future date and a
// student who isn't listed are refused, a student can't save, admins and
// teachers can; saving again updates the same records; Holiday saves the
// whole class-section as HOLIDAY; subject attendance leaves daily
// attendance as it was. Everything happens inside a transaction that is
// always rolled back; the actions write through it (@/lib/db is pointed at
// the transaction while a test runs). The Daily Attendance Report reads the
// class-section stored with each record, so a student who moved keeps their
// old records in the old class-section's report (A-39). A student sees their
// own records only (S-10).
import { afterAll, describe, expect, it, vi } from "vitest";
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
}));
vi.mock("@/lib/permissions", () => ({
  requireRole: vi.fn(async (...roles: string[]) => {
    // The real one redirects: nothing after it runs.
    if (!roles.includes(current.role)) throw new Error("NEXT_REDIRECT");
    return { user: { id: current.userId, role: current.role } };
  }),
  teacherAttendanceScope: () => ({}),
}));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  // The transaction's client while a test runs, the real one otherwise. A
  // transaction has no $transaction of its own: a batch runs in it, in order.
  const prisma = new Proxy(real.prisma, {
    get(target, key) {
      const tx = current.tx;
      if (tx && key === "$transaction") {
        return async (batch: unknown) => {
          if (typeof batch === "function") return batch(tx);
          const results: unknown[] = [];
          for (const query of batch as Promise<unknown>[]) {
            results.push(await query);
          }
          return results;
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
const { saveDailyAttendance, saveSubjectAttendance } =
  await import("@/features/attendance/actions");
const { getAttendanceSheet } = await import("@/features/attendance/queries");
const { getAttendanceReport } =
  await import("@/features/attendance/report/queries");
const { getStudentAttendance } =
  await import("@/features/attendance/student-attendance/queries");
const { studentAttendanceHistory, studentAttendanceSummary } =
  await import("@/features/attendance/history");
const { deleteClass, deleteSection } =
  await import("@/features/academic/actions");
const { deleteSubject } = await import("@/features/academic/subjects/actions");
const { updateSubjectAssign, deleteSubjectAssign } =
  await import("@/features/academic/subject-assign/actions");
const { deleteStudent } = await import("@/features/students/students/actions");
const { STUDENT_MESSAGES } = await import("@/features/students/students/rules");
const { fromIsoDate, todayAtSchool } = await import("@/lib/format");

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

/** The school's calendar date `days` from today: "2026-12-19". */
function schoolDay(days: number): string {
  const today = new Date(`${todayAtSchool()}T00:00:00.000Z`);
  today.setUTCDate(today.getUTCDate() + days);
  return today.toISOString().slice(0, 10);
}

/**
 * ZZ A: students 1-4 (1-2 in Dept 1, 3-4 in Dept 2) and an inactive
 * student 5; ZZ B: student 6. Sub 1 is assigned to ZZ A; Sub 2 isn't. An
 * admin and a teacher take attendance.
 */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await tx.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const sessionId = session.id;
  current.sessionId = sessionId;
  const schoolClass = await tx.schoolClass.create({
    data: { name: `ZZ Int AT Class ${tag}` },
  });
  const secA = await tx.section.create({ data: { name: `ZZ Int A ${tag}` } });
  const secB = await tx.section.create({ data: { name: `ZZ Int B ${tag}` } });
  const dept1 = await tx.department.create({
    data: { name: `ZZ Int AT Dept 1 ${tag}` },
  });
  const dept2 = await tx.department.create({
    data: { name: `ZZ Int AT Dept 2 ${tag}` },
  });
  const user = (id: string, role: string) =>
    tx.user.create({
      data: {
        id: `zz-int-at-${tag}-${id}`,
        name: `ZZ Int ${id} ${tag}`,
        email: `zz-int-at-${tag}-${id}@school.test`,
        role,
      },
    });
  const admin = await user("a1", "admin");
  const teacher = await user("t1", "teacher");
  const subject = (n: number) =>
    tx.subject.create({
      data: {
        name: `ZZ Int AT Sub ${n} ${tag}`,
        code: `ZZA${tag}${n}`.slice(0, 20),
        category: "MANDATORY",
        type: "THEORY",
      },
    });
  const sub1 = await subject(1);
  const sub2 = await subject(2);
  await tx.subjectAssign.create({
    data: {
      sessionId: session.id,
      classId: schoolClass.id,
      sectionId: secA.id,
      items: { create: { subjectId: sub1.id, teacherId: teacher.id } },
    },
  });
  const guardian = await tx.guardian.create({
    data: {
      name: `ZZ Int AT Guardian ${tag}`,
      phone: `+880${tag.length}${Date.now() % 1e8}`,
      phoneDigits: `880${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });
  async function student(
    no: number,
    sectionId: number,
    departmentId: number,
    status: "ACTIVE" | "INACTIVE" = "ACTIVE",
  ) {
    const login = await user(`s${no}`, "student");
    const created = await tx.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZA${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Student ${no}`,
        dateOfBirth: new Date("2015-01-01"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
        departmentId,
        status,
      },
    });
    await tx.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId,
        classId: schoolClass.id,
        sectionId,
        rollNo: no,
      },
    });
    return created.id;
  }
  const inA = [
    await student(1, secA.id, dept1.id),
    await student(2, secA.id, dept1.id),
    await student(3, secA.id, dept2.id),
    await student(4, secA.id, dept2.id),
  ];
  const inactive = await student(5, secA.id, dept1.id, "INACTIVE");
  const inB = await student(6, secB.id, dept1.id);
  return {
    sessionId: session.id,
    classId: schoolClass.id,
    secA: secA.id,
    secB: secB.id,
    dept1: dept1.id,
    dept2: dept2.id,
    admin,
    teacher,
    sub1: sub1.id,
    sub2: sub2.id,
    inA,
    inactive,
    inB,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

function signInAs(role: "admin" | "teacher" | "student", userId: string) {
  current.role = role;
  current.userId = userId;
}

type Row = { studentId: number; status: string; note: string };

/** ZZ A's grid: P, L (with a note), A, F. */
function mixedRows(f: Fixture): Row[] {
  const statuses = ["PRESENT", "LATE", "ABSENT", "HALF_DAY"];
  return f.inA.map((studentId, i) => ({
    studentId,
    status: statuses[i] ?? "PRESENT",
    note: i === 1 ? "Bus was late" : "",
  }));
}

function daily(f: Fixture, date: string, rows: Row[], extra = {}) {
  return {
    classId: f.classId,
    sectionId: f.secA,
    departmentId: null,
    date,
    holiday: false,
    rows,
    ...extra,
  };
}

function dailyOf(tx: Prisma.TransactionClient, f: Fixture) {
  return tx.attendance.findMany({
    where: { studentId: { in: [...f.inA, f.inactive, f.inB] } },
    orderBy: [{ date: "asc" }, { studentId: "asc" }],
    select: {
      id: true,
      studentId: true,
      sessionId: true,
      classId: true,
      sectionId: true,
      status: true,
      note: true,
      createdById: true,
      updatedById: true,
    },
  });
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("saveDailyAttendance", () => {
  it("saves one record per student with the class-section and session of the save", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const result = await saveDailyAttendance(
        daily(f, schoolDay(0), mixedRows(f)),
      );
      expect(result).toEqual({ ok: true });
      const saved = await dailyOf(tx, f);
      expect(
        saved.map((r) => [r.studentId, r.status, r.note, r.sectionId]),
      ).toEqual([
        [f.inA[0], "PRESENT", null, f.secA],
        [f.inA[1], "LATE", "Bus was late", f.secA],
        [f.inA[2], "ABSENT", null, f.secA],
        [f.inA[3], "HALF_DAY", null, f.secA],
      ]);
      for (const record of saved) {
        expect(record.sessionId).toBe(f.sessionId);
        expect(record.classId).toBe(f.classId);
        expect(record.createdById).toBe(f.admin.id);
        expect(record.updatedById).toBe(f.admin.id);
      }
    });
  });

  it("refuses a date after today and saves nothing", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const result = await saveDailyAttendance(
        daily(f, schoolDay(1), mixedRows(f)),
      );
      expect(result).toMatchObject({
        ok: false,
        error: "Date can't be in the future",
        fieldErrors: { date: "Date can't be in the future" },
      });
      expect(await dailyOf(tx, f)).toEqual([]);
    });
  });

  it("refuses a student who isn't listed: another section, or inactive", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      for (const stranger of [f.inB, f.inactive]) {
        const rows = [
          ...mixedRows(f),
          { studentId: stranger, status: "PRESENT", note: "" },
        ];
        expect(
          await saveDailyAttendance(daily(f, schoolDay(0), rows)),
        ).toMatchObject({ ok: false, code: "STALE" });
      }
      expect(await dailyOf(tx, f)).toEqual([]);
    });
  });

  it("refuses a student, and accepts an admin and a teacher (any past date)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("student", "zz-int-at-nobody");
      await expect(
        saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f))),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(await dailyOf(tx, f)).toEqual([]);

      signInAs("teacher", f.teacher.id);
      expect(
        await saveDailyAttendance(daily(f, schoolDay(-30), mixedRows(f))),
      ).toEqual({ ok: true });
      signInAs("admin", f.admin.id);
      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f))),
      ).toEqual({ ok: true });
      const saved = await dailyOf(tx, f);
      expect(saved).toHaveLength(8);
      expect(
        saved.slice(0, 4).every((r) => r.createdById === f.teacher.id),
      ).toBe(true);
    });
  });

  it("updates the same records when saved again: the count stays", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      const before = await dailyOf(tx, f);

      signInAs("teacher", f.teacher.id);
      const changed = mixedRows(f).map((row, i) =>
        i === 0
          ? { ...row, status: "ABSENT", note: "Fever" }
          : i === 2
            ? { ...row, status: "PRESENT" }
            : row,
      );
      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), changed)),
      ).toEqual({ ok: true });
      const after = await dailyOf(tx, f);
      expect(after).toHaveLength(4);
      expect(after.map((r) => r.id)).toEqual(before.map((r) => r.id));
      expect(after.map((r) => [r.status, r.note])).toEqual([
        ["ABSENT", "Fever"],
        ["LATE", "Bus was late"],
        ["PRESENT", null],
        ["HALF_DAY", null],
      ]);
      for (const record of after) {
        expect(record.createdById).toBe(f.admin.id);
        expect(record.updatedById).toBe(f.teacher.id);
      }
    });
  });

  it("saves the whole class-section as HOLIDAY, whatever the rows say", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      await saveDailyAttendance(daily(f, schoolDay(-1), mixedRows(f)));
      const result = await saveDailyAttendance(
        daily(f, schoolDay(-1), mixedRows(f).slice(0, 1), { holiday: true }),
      );
      expect(result).toEqual({ ok: true });
      const saved = await dailyOf(tx, f);
      expect(saved.map((r) => [r.studentId, r.status, r.note])).toEqual(
        f.inA.map((id) => [id, "HOLIDAY", null]),
      );
      const sheet = await getAttendanceSheet("admin", "daily", f.sessionId, {
        classId: f.classId,
        sectionId: f.secA,
        departmentId: null,
        subjectId: null,
        date: schoolDay(-1),
      });
      expect(sheet.holiday).toBe(true);
      expect(sheet.taken).toBe(true);
      // Holiday isn't a radio: the rows start at Present again.
      expect(sheet.rows.map((r) => r.status)).toEqual([
        "PRESENT",
        "PRESENT",
        "PRESENT",
        "PRESENT",
      ]);
    });
  });

  it("refuses Holiday with a department, and lists only that department", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const dept1Rows = mixedRows(f).slice(0, 2);
      expect(
        await saveDailyAttendance(
          daily(f, schoolDay(0), dept1Rows, {
            departmentId: f.dept1,
            holiday: true,
          }),
        ),
      ).toMatchObject({
        ok: false,
        fieldErrors: { holiday: "Clear Department to mark a holiday" },
      });
      expect(
        await saveDailyAttendance(
          daily(f, schoolDay(0), mixedRows(f), { departmentId: f.dept1 }),
        ),
      ).toMatchObject({ ok: false, code: "STALE" });
      expect(
        await saveDailyAttendance(
          daily(f, schoolDay(0), dept1Rows, { departmentId: f.dept1 }),
        ),
      ).toEqual({ ok: true });
      expect((await dailyOf(tx, f)).map((r) => r.studentId)).toEqual(
        f.inA.slice(0, 2),
      );
    });
  });

  it("refuses an invalid status or a note over 255 characters", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const rows = mixedRows(f);
      const holiday = rows.map((r, i) =>
        i === 0 ? { ...r, status: "HOLIDAY" } : r,
      );
      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), holiday)),
      ).toMatchObject({
        ok: false,
        fieldErrors: { "rows.0.status": expect.any(String) },
      });
      const long = rows.map((r, i) =>
        i === 3 ? { ...r, note: "x".repeat(256) } : r,
      );
      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), long)),
      ).toMatchObject({
        ok: false,
        fieldErrors: {
          "rows.3.note": "Note can't be more than 255 characters",
        },
      });
      expect(await dailyOf(tx, f)).toEqual([]);
    });
  });
});

describe("getAttendanceSheet", () => {
  it("lists the active students by roll, with their saved status and the statistics", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const search = {
        classId: f.classId,
        sectionId: f.secA,
        departmentId: null,
        subjectId: null,
        date: schoolDay(0),
      };
      const before = await getAttendanceSheet(
        "admin",
        "daily",
        f.sessionId,
        search,
      );
      expect(before.rows.map((r) => r.studentId)).toEqual(f.inA);
      expect(before.rows.every((r) => r.status === "PRESENT")).toBe(true);
      expect(before.taken).toBe(false);
      expect(before.stats.total).toBe(4);
      expect(before.stats.counts.PRESENT).toBe(0);

      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      const after = await getAttendanceSheet(
        "admin",
        "daily",
        f.sessionId,
        search,
      );
      expect(after.rows.map((r) => [r.status, r.note])).toEqual([
        ["PRESENT", ""],
        ["LATE", "Bus was late"],
        ["ABSENT", ""],
        ["HALF_DAY", ""],
      ]);
      expect(after.taken).toBe(true);
      expect(after.holiday).toBe(false);
      expect(after.stats.counts).toMatchObject({
        PRESENT: 1,
        LATE: 1,
        ABSENT: 1,
        HALF_DAY: 1,
      });
      expect(after.rows[0]?.classSection).toMatch(
        /^ZZ Int AT Class .+ \(ZZ Int A .+\)$/,
      );

      const dept2 = await getAttendanceSheet("admin", "daily", f.sessionId, {
        ...search,
        departmentId: f.dept2,
      });
      expect(dept2.rows.map((r) => r.studentId)).toEqual(f.inA.slice(2));
      expect(dept2.stats.total).toBe(2);
    });
  });
});

describe("saveSubjectAttendance", () => {
  function subject(f: Fixture, date: string, rows: Row[], subjectId = f.sub1) {
    return {
      classId: f.classId,
      sectionId: f.secA,
      subjectId,
      date,
      rows,
    };
  }

  it("saves per subject and leaves daily attendance unchanged (OQ-39)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("teacher", f.teacher.id);
      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      const dailyBefore = await dailyOf(tx, f);

      const allAbsent = f.inA.map((studentId) => ({
        studentId,
        status: "ABSENT",
        note: "",
      }));
      expect(
        await saveSubjectAttendance(subject(f, schoolDay(0), allAbsent)),
      ).toEqual({ ok: true });
      expect(
        await saveSubjectAttendance(subject(f, schoolDay(0), mixedRows(f))),
      ).toEqual({ ok: true });

      expect(await dailyOf(tx, f)).toEqual(dailyBefore);
      const saved = await tx.subjectAttendance.findMany({
        where: { studentId: { in: f.inA } },
        orderBy: { studentId: "asc" },
        select: { subjectId: true, status: true, sectionId: true },
      });
      expect(saved).toEqual([
        { subjectId: f.sub1, status: "PRESENT", sectionId: f.secA },
        { subjectId: f.sub1, status: "LATE", sectionId: f.secA },
        { subjectId: f.sub1, status: "ABSENT", sectionId: f.secA },
        { subjectId: f.sub1, status: "HALF_DAY", sectionId: f.secA },
      ]);
    });
  });

  it("refuses a subject the class-section isn't assigned, a future date and a stranger", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      expect(
        await saveSubjectAttendance(
          subject(f, schoolDay(0), mixedRows(f), f.sub2),
        ),
      ).toMatchObject({
        ok: false,
        fieldErrors: {
          subjectId: "This subject isn't assigned to this class and section.",
        },
      });
      expect(
        await saveSubjectAttendance(subject(f, schoolDay(1), mixedRows(f))),
      ).toMatchObject({ ok: false, fieldErrors: { date: expect.any(String) } });
      expect(
        await saveSubjectAttendance(
          subject(f, schoolDay(0), [
            { studentId: f.inB, status: "PRESENT", note: "" },
          ]),
        ),
      ).toMatchObject({ ok: false, code: "STALE" });
      signInAs("student", "zz-int-at-nobody");
      await expect(
        saveSubjectAttendance(subject(f, schoolDay(0), mixedRows(f))),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(
        await tx.subjectAttendance.count({
          where: { studentId: { in: [...f.inA, f.inB] } },
        }),
      ).toBe(0);
    });
  });
});

describe("getAttendanceReport", () => {
  const NAMES = { className: "ZZ Int", sectionName: "A" };

  function report(
    f: Fixture,
    sectionId: number,
    view: "details" | "short",
    date: string,
    roll: number | null = null,
  ) {
    return getAttendanceReport(
      "admin",
      f.sessionId,
      {
        view,
        classId: f.classId,
        sectionId,
        date,
        month: date.slice(0, 7),
        roll,
      },
      NAMES,
    );
  }

  it("reads the stored class-section: a student moved to ZZ B stays in ZZ A's old report", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const yesterday = schoolDay(-1);
      expect(
        await saveDailyAttendance(daily(f, yesterday, mixedRows(f))),
      ).toEqual({ ok: true });
      // Student 1 moves to ZZ B after their attendance was taken in ZZ A.
      const moved = f.inA[0] ?? 0;
      await tx.studentEnrollment.update({
        where: {
          studentId_sessionId: { studentId: moved, sessionId: f.sessionId },
        },
        data: { sectionId: f.secB, rollNo: 7 },
      });

      const inA = await report(f, f.secA, "details", yesterday);
      expect(inA.total).toBe(4);
      expect(
        inA.details.map((row) => [row.studentId, row.rollNo, row.status]),
      ).toEqual([
        [f.inA[1], 2, "LATE"],
        [f.inA[2], 3, "ABSENT"],
        [f.inA[3], 4, "HALF_DAY"],
        // No longer in ZZ A: no roll there, so last.
        [moved, null, "PRESENT"],
      ]);
      expect(inA.counts).toMatchObject({
        PRESENT: 1,
        LATE: 1,
        ABSENT: 1,
        HALF_DAY: 1,
      });

      // ZZ B lists them now, with no record there for that day.
      const inB = await report(f, f.secB, "details", yesterday);
      expect(
        inB.details.map((row) => [row.studentId, row.rollNo, row.status]),
      ).toEqual([
        [f.inB, 6, null],
        [moved, 7, null],
      ]);

      const month = await report(f, f.secA, "short", yesterday);
      const row = month.short.find((r) => r.studentId === moved);
      expect(row?.days[Number(yesterday.slice(8, 10)) - 1]).toBe("PRESENT");
      expect(row?.percent).toBe("100.00%");
      expect(month.dayCount).toBe(row?.days.length);
    });
  });

  it("shows the Roll Number asked for, and says when no student has it", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("teacher", f.teacher.id);
      const today = schoolDay(0);
      await saveDailyAttendance(daily(f, today, mixedRows(f)));
      const two = await report(f, f.secA, "details", today, 2);
      expect(
        two.details.map((row) => [row.rollNo, row.status, row.note]),
      ).toEqual([[2, "LATE", "Bus was late"]]);
      expect(two.total).toBe(1);
      const none = await report(f, f.secA, "details", today, 99);
      expect(none.total).toBe(0);
      expect(none.missingRoll).toBe(99);
    });
  });

  it("leaves subject attendance out (OQ-39)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const today = schoolDay(0);
      expect(
        await saveSubjectAttendance({
          classId: f.classId,
          sectionId: f.secA,
          subjectId: f.sub1,
          date: today,
          rows: f.inA.map((studentId) => ({
            studentId,
            status: "ABSENT",
            note: "",
          })),
        }),
      ).toEqual({ ok: true });
      const day = await report(f, f.secA, "details", today);
      expect(day.details.every((row) => row.status === null)).toBe(true);
      expect(day.counts.ABSENT).toBe(0);
      const month = await report(f, f.secA, "short", today);
      expect(month.short.every((row) => row.percent === "—")).toBe(true);
    });
  });
});

describe("getStudentAttendance", () => {
  it("shows the signed-in student their own records only, newest first", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const today = schoolDay(0);
      const yesterday = schoolDay(-1);
      await saveDailyAttendance(daily(f, today, mixedRows(f)));
      await saveDailyAttendance(
        daily(f, yesterday, mixedRows(f), { holiday: true }),
      );
      const login = await tx.student.findUniqueOrThrow({
        where: { id: f.inA[1] ?? 0 },
        select: { userId: true, admissionNo: true },
      });

      const details = await getStudentAttendance(login.userId, f.sessionId, {
        view: "details",
        month: today.slice(0, 7),
        date: null,
      });
      expect(details?.admissionNo).toBe(login.admissionNo);
      const expected = [[today, "LATE", "Bus was late"]];
      if (yesterday.startsWith(today.slice(0, 7))) {
        expected.push([yesterday, "HOLIDAY", ""]);
      }
      expect(details?.rows.map((r) => [r.date, r.status, r.note])).toEqual(
        expected,
      );

      // One day; the Short View's day.
      const oneDay = await getStudentAttendance(login.userId, f.sessionId, {
        view: "details",
        month: today.slice(0, 7),
        date: today,
      });
      expect(oneDay?.rows).toHaveLength(1);
      const short = await getStudentAttendance(login.userId, f.sessionId, {
        view: "short",
        month: today.slice(0, 7),
        date: null,
      });
      expect(short?.days[Number(today.slice(8, 10)) - 1]).toBe("LATE");
      expect(short?.days.filter(Boolean)).toHaveLength(expected.length);

      // Another student, and a login with no enrollment.
      const other = await tx.student.findUniqueOrThrow({
        where: { id: f.inB },
        select: { userId: true },
      });
      const theirs = await getStudentAttendance(other.userId, f.sessionId, {
        view: "details",
        month: today.slice(0, 7),
        date: null,
      });
      expect(theirs?.rows).toEqual([]);
      expect(
        await getStudentAttendance(f.admin.id, f.sessionId, {
          view: "short",
          month: today.slice(0, 7),
          date: null,
        }),
      ).toBeNull();
    });
  });
});

describe("the student details attendance (A-55, T-18)", () => {
  it("counts the session's daily records and pages them newest first", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const studentId = f.inA[1] ?? 0;
      // Student 2: Late today, Holiday yesterday, Absent 2 days ago, and
      // a subject absence that must not count (OQ-39).
      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      await saveDailyAttendance(
        daily(f, schoolDay(-1), mixedRows(f), { holiday: true }),
      );
      await saveDailyAttendance(
        daily(
          f,
          schoolDay(-2),
          f.inA.map((id) => ({ studentId: id, status: "ABSENT", note: "" })),
        ),
      );
      await saveSubjectAttendance({
        classId: f.classId,
        sectionId: f.secA,
        subjectId: f.sub1,
        date: schoolDay(-3),
        rows: f.inA.map((id) => ({
          studentId: id,
          status: "ABSENT",
          note: "",
        })),
      });

      const summary = await studentAttendanceSummary(studentId, f.sessionId);
      expect(summary.counts).toMatchObject({
        LATE: 1,
        HOLIDAY: 1,
        ABSENT: 1,
        PRESENT: 0,
        LEAVE: 0,
      });
      // Holiday left out: 1 attended of 2 counted days.
      expect(summary.percent).toBe("50.00%");

      const first = await studentAttendanceHistory(studentId, f.sessionId, {
        page: 1,
        perPage: 10,
      });
      expect(first.total).toBe(3);
      expect(first.pageCount).toBe(1);
      expect(first.rows.map((row) => [row.status, row.note])).toEqual([
        ["Late", "Bus was late"],
        ["Holiday", ""],
        ["Absent", ""],
      ]);
      expect(first.rows[0]?.date).toMatch(
        /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day \d{1,2} [A-Z][a-z]+ \d{4}$/,
      );
      // A page past the end shows the last one.
      const past = await studentAttendanceHistory(studentId, f.sessionId, {
        page: 9,
        perPage: 10,
      });
      expect(past.page).toBe(1);
      expect(past.rows).toHaveLength(3);

      // Another session, or none: nothing.
      const none = await studentAttendanceSummary(studentId, f.sessionId + 1);
      expect(none.percent).toBe("—");
      expect(
        (
          await studentAttendanceHistory(studentId, null, {
            page: 1,
            perPage: 10,
          })
        ).rows,
      ).toEqual([]);
      // A student with no record yet.
      expect((await studentAttendanceSummary(f.inB, f.sessionId)).percent).toBe(
        "—",
      );
    });
  });
});

describe("approved leave in attendance (BR-T5, OQ-22)", () => {
  /** A leave request of `studentId` for `start`…`end`, made directly. */
  async function leave(
    tx: Prisma.TransactionClient,
    f: Fixture,
    studentId: number,
    start: string,
    end: string,
    status: "PENDING" | "APPROVED" | "REJECTED" = "APPROVED",
  ) {
    const type = await tx.leaveType.create({
      data: {
        name: `ZZ Int AT Leave ${studentId} ${start} ${status} ${Math.random().toString(36).slice(2, 7)}`,
      },
    });
    const decided = status !== "PENDING";
    return tx.leaveRequest.create({
      data: {
        sessionId: f.sessionId,
        studentId,
        leaveTypeId: type.id,
        startDate: fromIsoDate(start),
        endDate: fromIsoDate(end),
        days: 1,
        status,
        requestedById: f.admin.id,
        approvedById: decided ? f.admin.id : null,
        approvedAt: decided ? new Date() : null,
        updatedById: f.admin.id,
      },
    });
  }

  function search(f: Fixture, date: string, subjectId: number | null = null) {
    return {
      classId: f.classId,
      sectionId: f.secA,
      departmentId: null,
      subjectId,
      date,
    };
  }

  const leaveNotApproved =
    "Leave can be chosen only for students on approved leave.";

  it("marks only approved leave covering the date, starting as Leave, a saved status kept", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("teacher", f.teacher.id);
      const [s1, s2, s3, s4] = f.inA.map((id) => id);
      if (!s1 || !s2 || !s3 || !s4) throw new Error("four students");
      await leave(tx, f, s1, schoolDay(-1), schoolDay(1));
      await leave(tx, f, s2, schoolDay(-1), schoolDay(1), "PENDING");
      await leave(tx, f, s3, schoolDay(-1), schoolDay(1), "REJECTED");
      await leave(tx, f, s4, schoolDay(-5), schoolDay(-2));

      for (const [kind, subjectId] of [
        ["daily", null],
        ["subject", f.sub1],
      ] as const) {
        const sheet = await getAttendanceSheet(
          "teacher",
          kind,
          f.sessionId,
          search(f, schoolDay(0), subjectId),
        );
        expect(sheet.rows.map((r) => [r.onLeave, r.status])).toEqual([
          [true, "LEAVE"],
          [false, "PRESENT"],
          [false, "PRESENT"],
          [false, "PRESENT"],
        ]);
      }
      // Student 4's leave covers two days ago.
      const before = await getAttendanceSheet(
        "teacher",
        "daily",
        f.sessionId,
        search(f, schoolDay(-2)),
      );
      expect(before.rows.map((r) => r.onLeave)).toEqual([
        false,
        false,
        false,
        true,
      ]);

      // A saved status stays as it was; the row is still On Leave.
      await saveDailyAttendance(
        daily(
          f,
          schoolDay(0),
          f.inA.map((studentId) => ({
            studentId,
            status: "ABSENT",
            note: "",
          })),
        ),
      );
      const after = await getAttendanceSheet(
        "teacher",
        "daily",
        f.sessionId,
        search(f, schoolDay(0)),
      );
      expect(after.rows[0]).toMatchObject({ onLeave: true, status: "ABSENT" });
    });
  });

  it("saves Leave only for a student on approved leave that day, daily and subject", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const [s1, s2] = f.inA;
      if (!s1 || !s2) throw new Error("two students");
      await leave(tx, f, s1, schoolDay(0), schoolDay(0));
      await leave(tx, f, s2, schoolDay(0), schoolDay(0), "PENDING");
      const rows = (leaveFor: number[]) =>
        f.inA.map((studentId) => ({
          studentId,
          status: leaveFor.includes(studentId) ? "LEAVE" : "PRESENT",
          note: "",
        }));

      // Student 2's leave is only pending: nothing is saved.
      const refused = {
        ok: false,
        error: leaveNotApproved,
        fieldErrors: { "rows.1.status": leaveNotApproved },
      };
      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), rows([s1, s2]))),
      ).toEqual(refused);
      // Approved leave covers today, not yesterday.
      expect(
        await saveDailyAttendance(daily(f, schoolDay(-1), rows([s1]))),
      ).toMatchObject({
        ok: false,
        fieldErrors: { "rows.0.status": leaveNotApproved },
      });
      expect(await dailyOf(tx, f)).toEqual([]);

      expect(
        await saveDailyAttendance(daily(f, schoolDay(0), rows([s1]))),
      ).toEqual({ ok: true });
      expect((await dailyOf(tx, f)).map((r) => r.status)).toEqual([
        "LEAVE",
        "PRESENT",
        "PRESENT",
        "PRESENT",
      ]);

      const subject = (leaveFor: number[]) => ({
        classId: f.classId,
        sectionId: f.secA,
        subjectId: f.sub1,
        date: schoolDay(0),
        rows: rows(leaveFor),
      });
      expect(await saveSubjectAttendance(subject([s2]))).toMatchObject({
        ok: false,
        fieldErrors: { "rows.1.status": leaveNotApproved },
      });
      expect(await saveSubjectAttendance(subject([s1]))).toEqual({ ok: true });
      const sheet = await getAttendanceSheet(
        "admin",
        "subject",
        f.sessionId,
        search(f, schoolDay(0), f.sub1),
      );
      expect(sheet.stats.counts.LEAVE).toBe(1);
      expect(sheet.rows[0]).toMatchObject({ onLeave: true, status: "LEAVE" });

      // Holiday still covers every row, the student on leave too.
      expect(
        await saveDailyAttendance(
          daily(f, schoolDay(0), rows([s1]), { holiday: true }),
        ),
      ).toEqual({ ok: true });
      expect(new Set((await dailyOf(tx, f)).map((r) => r.status))).toEqual(
        new Set(["HOLIDAY"]),
      );
    });
  });

  it("leaves Leave out of Total and the percentage; the Leave tile counts it", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      const [s1] = f.inA;
      if (!s1) throw new Error("one student");
      await leave(tx, f, s1, schoolDay(-2), schoolDay(-1));
      const only = (date: string, status: string) =>
        saveDailyAttendance(
          daily(f, date, [{ studentId: s1, status, note: "" }]),
        );
      expect(await only(schoolDay(-3), "ABSENT")).toEqual({ ok: true });
      expect(await only(schoolDay(-2), "LEAVE")).toEqual({ ok: true });
      expect(await only(schoolDay(-1), "LEAVE")).toEqual({ ok: true });
      expect(await only(schoolDay(0), "PRESENT")).toEqual({ ok: true });

      const summary = await studentAttendanceSummary(s1, f.sessionId);
      expect(summary.counts).toMatchObject({ PRESENT: 1, ABSENT: 1, LEAVE: 2 });
      // P1 A1 LV2: 1 attended of 2 counted days.
      expect(summary.percent).toBe("50.00%");
    });
  });
});

describe("the guards attendance adds (BR-G3)", () => {
  it("keeps a class, section, subject, Subject Assign row and student that attendance uses", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      await saveSubjectAttendance({
        classId: f.classId,
        sectionId: f.secA,
        subjectId: f.sub1,
        date: schoolDay(0),
        rows: f.inA.map((id) => ({
          studentId: id,
          status: "PRESENT",
          note: "",
        })),
      });
      const names = await tx.subjectAssign.findFirstOrThrow({
        where: {
          sessionId: f.sessionId,
          classId: f.classId,
          sectionId: f.secA,
        },
        select: {
          id: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      });
      const sub1 = await tx.subject.findUniqueOrThrow({
        where: { id: f.sub1 },
        select: { name: true },
      });
      const classSection = `${names.class.name} (${names.section.name})`;
      const hasAttendance = `${sub1.name} has subject attendance in ${classSection} and can't be removed.`;

      // Subject Assign: Sub 1 can't leave ZZ A's assign, nor the assign go.
      const rows = [{ subjectId: String(f.sub2), teacherId: f.teacher.id }];
      expect(
        await updateSubjectAssign(names.id, {
          classId: String(f.classId),
          sectionId: String(f.secA),
          status: "ACTIVE",
          rows,
        }),
      ).toEqual({ ok: false, error: hasAttendance });
      expect(await deleteSubjectAssign(names.id)).toEqual({
        ok: false,
        error: hasAttendance,
        code: "IN_USE",
      });
      // Keeping Sub 1 saves.
      expect(
        await updateSubjectAssign(names.id, {
          classId: String(f.classId),
          sectionId: String(f.secA),
          status: "ACTIVE",
          rows: [
            { subjectId: String(f.sub1), teacherId: f.teacher.id },
            ...rows,
          ],
        }),
      ).toEqual({ ok: true, data: { id: names.id } });

      // Sub 1 and ZZ A are refused too (Subject Assign and the students
      // are named first; the next test reaches the attendance message).
      expect(await deleteSubject(f.sub1)).toMatchObject({ ok: false });
      expect(await deleteSection(f.secA)).toMatchObject({
        ok: false,
        code: "IN_USE",
      });

      // A student with attendance: the records message (P2003).
      expect(await deleteStudent(f.inA[0])).toEqual({
        ok: false,
        error: STUDENT_MESSAGES.hasRecords,
        code: "IN_USE",
      });
      expect(await tx.student.count({ where: { id: f.inA[0] ?? 0 } })).toBe(1);
    });
  });

  it("names attendance when nothing else uses the class, section or subject", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      signInAs("admin", f.admin.id);
      await saveSubjectAttendance({
        classId: f.classId,
        sectionId: f.secA,
        subjectId: f.sub1,
        date: schoolDay(0),
        rows: f.inA.map((id) => ({
          studentId: id,
          status: "PRESENT",
          note: "",
        })),
      });
      await saveDailyAttendance(daily(f, schoolDay(0), mixedRows(f)));
      // Clear the other users the fixture made: Subject Assign, the
      // enrollments and Class Setup (all inside the rolled-back transaction).
      await tx.subjectAssignItem.deleteMany({
        where: { subjectAssign: { classId: f.classId } },
      });
      await tx.subjectAssign.deleteMany({ where: { classId: f.classId } });
      await tx.studentEnrollment.deleteMany({
        where: { classId: f.classId },
      });
      await tx.classSetupSection.deleteMany({
        where: { classSetup: { classId: f.classId } },
      });
      await tx.classSetup.deleteMany({ where: { classId: f.classId } });

      expect(await deleteSubject(f.sub1)).toEqual({
        ok: false,
        error: "This subject is used in attendance and can't be deleted.",
        code: "IN_USE",
      });
      expect(await deleteClass(f.classId)).toEqual({
        ok: false,
        error: "This class is used in attendance and can't be deleted.",
        code: "IN_USE",
      });
      expect(await deleteSection(f.secA)).toEqual({
        ok: false,
        error: "This section is used in attendance and can't be deleted.",
        code: "IN_USE",
      });
      expect(await tx.subject.count({ where: { id: f.sub1 } })).toBe(1);
      expect(await tx.schoolClass.count({ where: { id: f.classId } })).toBe(1);
      expect(await tx.section.count({ where: { id: f.secA } })).toBe(1);
    });
  });
});
