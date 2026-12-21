// A-34 Promote Students on the real database (school_test; BR-P9, OQ-37):
// classResults and the list's results (the Final Exam, as the Marksheet
// gives it); promoteStudents SAME (the enrollment moves, one history row
// each) and NEXT (a new enrollment in the next session, created once and
// never current; the old one unchanged); all or nothing; the refusals;
// admins only; the history, the class-sections left and their results; the
// delete guards. Every test but the parallel ones and the class and section
// delete runs inside a transaction that is always rolled back; those make a
// fixture of their own and delete exactly its records. The fixture works in
// a session of its own, named with a free 4-digit year, so NEXT never
// touches 2026 or 2027.
import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

const current = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
  role: "admin" as "admin" | "teacher" | "student",
  userId: "",
  sessionId: 0,
  sessionName: "",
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
    name: current.sessionName,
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
const { promoteStudents } =
  await import("@/features/students/promotion/actions");
const { promoteList, promoteOptions, promotionHistory, promotionResults } =
  await import("@/features/students/promotion/queries");
const { PROMOTE_MESSAGES: M } =
  await import("@/features/students/promotion/rules");
const { classResults, loadStudentMarksheet, studentResults } =
  await import("@/features/examination/results/queries");
const { studentClassSections } = await import("@/features/students/enrollment");
const { deleteStudent } = await import("@/features/students/students/actions");
const { STUDENT_MESSAGES } = await import("@/features/students/students/rules");
const { deleteClass, deleteSection } =
  await import("@/features/academic/actions");

class Rollback extends Error {}

/** Runs `work` in a transaction the actions write through, and undoes it all. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  current.role = "admin";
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
      { timeout: 60_000 },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

type Db = Prisma.TransactionClient;

/** A year whose session and the next one's don't exist in school_test. */
async function freeYear(db: Db): Promise<number> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const year = 1100 + Math.floor(Math.random() * 700);
    const taken = await db.academicSession.count({
      where: { name: { in: [String(year), String(year + 1)] } },
    });
    if (taken === 0) return year;
  }
  throw new Error("no free year for the fixture's sessions");
}

/**
 * The fixture's own session Y (the working one), classes One and Two with
 * sections A and B (Class Setup: One → A, Two → B), a shift, an admin, a
 * teacher, a guardian and students 1–4 in One (A), rolls 1–4, with logins;
 * student 5 in Two (B), roll 3. With `records`: the Final Exam of One (A)
 * with two subjects (student 1 passes, 2 fails, 3 has one mark, 4 none)
 * and student 1's attendance on one day.
 */
async function fixture(db: Db, { records = true } = {}) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const year = await freeYear(db);
  const session = await db.academicSession.create({
    data: { name: String(year), isCurrent: false },
  });
  current.sessionId = session.id;
  current.sessionName = session.name;

  const schoolClass = (name: string) =>
    db.schoolClass.create({ data: { name: `ZZ Int PR ${name} ${tag}` } });
  const one = await schoolClass("One");
  const two = await schoolClass("Two");
  const secA = await db.section.create({
    data: { name: `ZZ Int PR A ${tag}` },
  });
  const secB = await db.section.create({
    data: { name: `ZZ Int PR B ${tag}` },
  });
  const setupOne = await db.classSetup.create({ data: { classId: one.id } });
  const setupTwo = await db.classSetup.create({ data: { classId: two.id } });
  await db.classSetupSection.create({
    data: { classSetupId: setupOne.id, sectionId: secA.id },
  });
  await db.classSetupSection.create({
    data: { classSetupId: setupTwo.id, sectionId: secB.id },
  });
  const shift = await db.shift.create({
    data: { name: `ZZ Int PR Shift ${tag}` },
  });

  const user = (id: string, role: string) =>
    db.user.create({
      data: {
        id: `zz-int-pr-${tag}-${id}`,
        name: `ZZ Int PR ${id}`,
        email: `zz-int-pr-${tag}-${id}@school.test`,
        role,
      },
    });
  const admin = await user("a1", "admin");
  const teacher = await user("t1", "teacher");
  current.userId = admin.id;
  const guardian = await db.guardian.create({
    data: {
      name: `ZZ Int PR Guardian ${tag}`,
      phone: "+8801722222222",
      phoneDigits: `884${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });

  async function student(
    no: number,
    place: { classId: number; sectionId: number },
    rollNo: number,
  ) {
    const login = await user(`s${no}`, "student");
    const created = await db.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZP${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Promote ${no}`,
        dateOfBirth: new Date("2018-05-05"),
        admissionDate: new Date("2025-01-01"),
        guardianId: guardian.id,
      },
    });
    const enrollment = await db.studentEnrollment.create({
      data: {
        studentId: created.id,
        sessionId: session.id,
        ...place,
        shiftId: shift.id,
        rollNo,
      },
    });
    return { id: created.id, userId: login.id, enrollmentId: enrollment.id };
  }
  const oneA = { classId: one.id, sectionId: secA.id };
  const twoB = { classId: two.id, sectionId: secB.id };
  const s1 = await student(1, oneA, 1);
  const s2 = await student(2, oneA, 2);
  const s3 = await student(3, oneA, 3);
  const s4 = await student(4, oneA, 4);
  const s5 = await student(5, twoB, 3);

  const subjectIds: number[] = [];
  const assignIds: number[] = [];
  if (records) {
    const exam = await db.examType.findUnique({
      where: { name: "Final Exam" },
      select: { id: true },
    });
    if (!exam) throw new Error("school_test needs the exam seed (Final Exam)");
    // [student, subject 1, subject 2]: null = no entry.
    const marks: [number, number | null, number | null][] = [
      [s1.id, 85, 90],
      [s2.id, 85, 10],
      [s3.id, 85, null],
    ];
    for (const [index, column] of [1, 2].entries()) {
      const subject = await db.subject.create({
        data: {
          name: `ZZ Int PR Subject ${column} ${tag}`,
          code: `ZZP${tag}${column}`.slice(0, 20),
          category: "MANDATORY",
          type: "THEORY",
        },
      });
      subjectIds.push(subject.id);
      const assign = await db.examAssign.create({
        data: {
          sessionId: session.id,
          examTypeId: exam.id,
          ...oneA,
          subjectId: subject.id,
          totalMark: 100,
        },
      });
      assignIds.push(assign.id);
      const register = await db.marksRegister.create({
        data: { sessionId: session.id, examAssignId: assign.id },
      });
      for (const [studentId, ...scores] of marks) {
        const score = scores[index];
        if (score === null || score === undefined) continue;
        await db.marksRegisterEntry.create({
          data: {
            marksRegisterId: register.id,
            studentId,
            obtainedTotal: score,
          },
        });
      }
    }
    await db.attendance.create({
      data: {
        sessionId: session.id,
        studentId: s1.id,
        ...oneA,
        date: new Date("2026-03-01T00:00:00.000Z"),
        status: "PRESENT",
        createdById: admin.id,
        updatedById: admin.id,
      },
    });
  }

  return {
    tag,
    year,
    sessionId: session.id,
    sessionName: session.name,
    nextName: String(year + 1),
    one: one.id,
    two: two.id,
    secA: secA.id,
    secB: secB.id,
    setupOne: setupOne.id,
    setupTwo: setupTwo.id,
    shift: shift.id,
    admin: admin.id,
    teacher: teacher.id,
    guardian: guardian.id,
    oneA,
    twoB,
    s1,
    s2,
    s3,
    s4,
    s5,
    subjectIds,
    assignIds,
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** A promotion request from One (A) to Two (B); rows: [student, roll]. */
function request(
  f: Fixture,
  rows: [{ id: number }, number | string][],
  over: Record<string, unknown> = {},
) {
  return {
    sessionId: f.sessionId,
    fromClassId: f.one,
    fromSectionId: f.secA,
    target: "SAME",
    toClassId: f.two,
    toSectionId: f.secB,
    rows: rows.map(([student, rollNo]) => ({
      studentId: student.id,
      rollNo: String(rollNo),
    })),
    ...over,
  };
}

async function enrollmentsOf(db: Db, ids: number[]) {
  return db.studentEnrollment.findMany({
    where: { studentId: { in: ids } },
    orderBy: [{ studentId: "asc" }, { sessionId: "asc" }],
    select: {
      studentId: true,
      sessionId: true,
      classId: true,
      sectionId: true,
      shiftId: true,
      rollNo: true,
      status: true,
    },
  });
}

async function untouchedCounts(db: Db, f: Fixture) {
  const students = [f.s1.id, f.s2.id, f.s3.id];
  return {
    attendance: await db.attendance.findMany({
      where: { studentId: { in: students } },
      select: { id: true, classId: true, sectionId: true, sessionId: true },
    }),
    marks: await db.marksRegisterEntry.count({
      where: { studentId: { in: students } },
    }),
  };
}

describe("the Final Exam's results (classResults)", () => {
  it("complete → Pass / Fail; incomplete or none → Pending; the Marksheet agrees", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const exam = await db.examType.findUnique({
        where: { name: "Final Exam" },
      });
      const ids = [f.s1.id, f.s2.id, f.s3.id, f.s4.id];
      const results = await classResults(
        f.sessionId,
        f.oneA,
        exam?.id ?? 0,
        ids,
      );
      expect([...results.values()]).toEqual([
        { status: "complete", result: "Pass" },
        { status: "complete", result: "Fail" },
        { status: "incomplete", result: null },
        { status: "none", result: null },
      ]);
      expect([
        ...(await promotionResults(f.sessionId, f.oneA, ids)).values(),
      ]).toEqual(["PASS", "FAIL", "PENDING", "PENDING"]);
      // The same answer as each student's own Marksheet (S-09).
      for (const [student, result] of [
        [f.s1, "Pass"],
        [f.s2, "Fail"],
        [f.s3, "Incomplete"],
        [f.s4, "-"],
      ] as const) {
        const page = await loadStudentMarksheet(student.userId, f.sessionId, {
          type: String(exam?.id),
        });
        expect(page).toMatchObject({ marksheet: { sheet: { result } } });
      }
    });
  });

  it("is Pending for a class-section without a Final Exam", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const results = await promotionResults(f.sessionId, f.twoB, [f.s5.id]);
      expect(results.get(f.s5.id)).toBe("PENDING");
    });
  });
});

describe("the page's reads", () => {
  it("offers the session and the next year; an inactive next session is refused", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const working = {
        id: f.sessionId,
        name: f.sessionName,
        isCurrent: false,
      };
      const options = await promoteOptions(working);
      expect(options.sessions).toEqual([
        {
          value: "SAME",
          label: f.sessionName,
          hint: "Students move to the new class now.",
          error: null,
        },
        {
          value: "NEXT",
          label: f.nextName,
          hint: `Adds their ${f.nextName} class. Students see it when ${f.nextName} becomes the current session.`,
          error: null,
        },
      ]);
      expect(options.next).toEqual({
        name: f.nextName,
        id: null,
        isCurrent: false,
        active: true,
      });
      await db.academicSession.create({
        data: { name: f.nextName, status: "INACTIVE" },
      });
      const closed = await promoteOptions(working);
      expect(closed.sessions[1]?.error).toBe(
        `Session ${f.nextName} is inactive.`,
      );
    });
  });

  it("lists the Active students of the class-section by roll, with the guardian and result", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await db.student.update({
        where: { id: f.s4.id },
        data: { status: "INACTIVE" },
      });
      const search = {
        fromClassId: f.one,
        fromSectionId: f.secA,
        target: "SAME" as const,
        toClassId: f.two,
        toSectionId: f.secB,
      };
      const list = await promoteList(f.sessionId, search, null);
      expect(list.rows.map((row) => [row.id, row.rollNo, row.result])).toEqual([
        [f.s1.id, 1, "PASS"],
        [f.s2.id, 2, "FAIL"],
        [f.s3.id, 3, "PENDING"],
      ]);
      expect(list.rows[0]).toMatchObject({
        name: "ZZ Int Promote 1",
        guardianName: `ZZ Int PR Guardian ${f.tag}`,
        guardianPhone: "+8801722222222",
      });
      expect(list.fromLabel).toBe(
        `ZZ Int PR One ${f.tag} (ZZ Int PR A ${f.tag})`,
      );
      expect(list.skipped).toBe(0);
    });
  });

  it("NEXT leaves out and counts the students who have a class there", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const next = await db.academicSession.create({
        data: { name: f.nextName },
      });
      await db.studentEnrollment.create({
        data: { studentId: f.s2.id, sessionId: next.id, ...f.twoB, rollNo: 1 },
      });
      const list = await promoteList(
        f.sessionId,
        {
          fromClassId: f.one,
          fromSectionId: f.secA,
          target: "NEXT",
          toClassId: f.two,
          toSectionId: f.secB,
        },
        { name: f.nextName, id: next.id, isCurrent: false, active: true },
      );
      expect(list.rows.map((row) => row.id)).toEqual([
        f.s1.id,
        f.s3.id,
        f.s4.id,
      ]);
      expect(list.skipped).toBe(1);
    });
  });
});

describe("promoteStudents SAME", () => {
  it("moves the enrollments now and saves one history row each; nothing else changes", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const before = await untouchedCounts(db, f);
      const result = await promoteStudents(
        request(f, [
          [f.s1, 5],
          [f.s2, 6],
        ]),
      );
      expect(result).toEqual({ ok: true, data: { count: 2 } });
      expect(await enrollmentsOf(db, [f.s1.id, f.s2.id, f.s3.id])).toEqual([
        {
          studentId: f.s1.id,
          sessionId: f.sessionId,
          ...f.twoB,
          shiftId: f.shift,
          rollNo: 5,
          status: "ACTIVE",
        },
        {
          studentId: f.s2.id,
          sessionId: f.sessionId,
          ...f.twoB,
          shiftId: f.shift,
          rollNo: 6,
          status: "ACTIVE",
        },
        {
          studentId: f.s3.id,
          sessionId: f.sessionId,
          ...f.oneA,
          shiftId: f.shift,
          rollNo: 3,
          status: "ACTIVE",
        },
      ]);
      const history = await db.studentPromotion.findMany({
        where: { studentId: { in: [f.s1.id, f.s2.id] } },
        orderBy: { studentId: "asc" },
      });
      expect(history).toMatchObject([
        {
          studentId: f.s1.id,
          fromSessionId: f.sessionId,
          fromClassId: f.one,
          fromSectionId: f.secA,
          fromRollNo: 1,
          toSessionId: f.sessionId,
          toClassId: f.two,
          toSectionId: f.secB,
          toRollNo: 5,
          result: "PASS",
          promotedById: f.admin,
        },
        { studentId: f.s2.id, fromRollNo: 2, toRollNo: 6, result: "FAIL" },
      ]);
      // Attendance and marks keep the class-section they were saved in.
      expect(await untouchedCounts(db, f)).toEqual(before);
      // No session was added.
      expect(
        await db.academicSession.count({ where: { name: f.nextName } }),
      ).toBe(0);
    });
  });

  it("refuses the same class-section", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const result = await promoteStudents(
        request(f, [[f.s1, 1]], { toClassId: f.one, toSectionId: f.secA }),
      );
      expect(result).toEqual({ ok: false, error: M.sameClass });
    });
  });

  it("one bad roll among several students: every message, nothing saved", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const before = await enrollmentsOf(db, [f.s1.id, f.s2.id, f.s3.id]);
      // Roll 3 is student 5's in Two (B).
      const taken = await promoteStudents(
        request(f, [
          [f.s1, 7],
          [f.s2, 3],
          [f.s3, 8],
        ]),
      );
      expect(taken).toEqual({
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: {
          [`roll.${f.s2.id}`]: `Roll No 3 is already used in ZZ Int PR Two ${f.tag} (ZZ Int PR B ${f.tag})`,
        },
      });
      const typed = await promoteStudents(
        request(f, [
          [f.s1, ""],
          [f.s2, 9],
          [f.s3, 9],
        ]),
      );
      expect(typed).toEqual({
        ok: false,
        error: "Check the highlighted fields.",
        fieldErrors: {
          [`roll.${f.s1.id}`]: "Roll No is required",
          [`roll.${f.s2.id}`]: "Roll No 9 is entered twice",
          [`roll.${f.s3.id}`]: "Roll No 9 is entered twice",
        },
      });
      expect(await enrollmentsOf(db, [f.s1.id, f.s2.id, f.s3.id])).toEqual(
        before,
      );
      expect(
        await db.studentPromotion.count({
          where: { studentId: { in: [f.s1.id, f.s2.id, f.s3.id] } },
        }),
      ).toBe(0);
    });
  });

  it.each([
    ["a student who left the class", "left"],
    ["an inactive student", "inactive"],
    ["an inactive enrollment", "enrollment"],
    ["a target section not in Class Setup", "section"],
    ["a Class Setup made inactive", "setup"],
    ["another working session", "session"],
  ])("refuses %s: the list has changed, nothing saved", async (_, change) => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      let over: Record<string, unknown> = {};
      if (change === "left") {
        await db.studentEnrollment.update({
          where: { id: f.s1.enrollmentId },
          data: { ...f.twoB, rollNo: 50 },
        });
      } else if (change === "inactive") {
        await db.student.update({
          where: { id: f.s1.id },
          data: { status: "INACTIVE" },
        });
      } else if (change === "enrollment") {
        await db.studentEnrollment.update({
          where: { id: f.s1.enrollmentId },
          data: { status: "INACTIVE" },
        });
      } else if (change === "section") {
        // Section A is not linked to class Two.
        over = { toSectionId: f.secA };
      } else if (change === "setup") {
        await db.classSetup.update({
          where: { id: f.setupTwo },
          data: { status: "INACTIVE" },
        });
      } else {
        over = { sessionId: f.sessionId + 100_000 };
      }
      const before = await enrollmentsOf(db, [f.s1.id, f.s2.id]);
      const result = await promoteStudents(
        request(
          f,
          [
            [f.s1, 5],
            [f.s2, 6],
          ],
          over,
        ),
      );
      expect(result).toEqual({
        ok: false,
        error: M.listChanged,
        code: "STALE",
      });
      expect(await enrollmentsOf(db, [f.s1.id, f.s2.id])).toEqual(before);
      expect(
        await db.studentPromotion.count({
          where: { studentId: { in: [f.s1.id, f.s2.id] } },
        }),
      ).toBe(0);
    });
  });

  it("refuses teachers and students", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      for (const role of ["teacher", "student"] as const) {
        current.role = role;
        await expect(promoteStudents(request(f, [[f.s1, 5]]))).rejects.toThrow(
          "NEXT_REDIRECT",
        );
      }
      current.role = "admin";
      expect(
        await db.studentPromotion.count({ where: { studentId: f.s1.id } }),
      ).toBe(0);
    });
  });
});

describe("promoteStudents NEXT", () => {
  it("adds the next year's enrollment, keeps the old one, creates the session once, never current", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      const before = await untouchedCounts(db, f);
      const first = await promoteStudents(
        request(
          f,
          [
            [f.s1, 1],
            [f.s2, 2],
          ],
          { target: "NEXT" },
        ),
      );
      expect(first).toEqual({ ok: true, data: { count: 2 } });
      const next = await db.academicSession.findMany({
        where: { name: f.nextName },
      });
      expect(next).toHaveLength(1);
      expect(next[0]).toMatchObject({ isCurrent: false, status: "ACTIVE" });
      const nextId = next[0]?.id;
      expect(await enrollmentsOf(db, [f.s1.id, f.s2.id])).toEqual([
        {
          studentId: f.s1.id,
          sessionId: f.sessionId,
          ...f.oneA,
          shiftId: f.shift,
          rollNo: 1,
          status: "ACTIVE",
        },
        {
          studentId: f.s1.id,
          sessionId: nextId,
          ...f.twoB,
          shiftId: f.shift,
          rollNo: 1,
          status: "ACTIVE",
        },
        {
          studentId: f.s2.id,
          sessionId: f.sessionId,
          ...f.oneA,
          shiftId: f.shift,
          rollNo: 2,
          status: "ACTIVE",
        },
        {
          studentId: f.s2.id,
          sessionId: nextId,
          ...f.twoB,
          shiftId: f.shift,
          rollNo: 2,
          status: "ACTIVE",
        },
      ]);
      expect(
        await db.studentPromotion.findFirst({ where: { studentId: f.s1.id } }),
      ).toMatchObject({
        fromSessionId: f.sessionId,
        toSessionId: nextId,
        fromRollNo: 1,
        toRollNo: 1,
        result: "PASS",
      });
      expect(await untouchedCounts(db, f)).toEqual(before);

      // A second promotion into it adds no session; the same class is
      // allowed (student 3 repeats One (A)).
      const again = await promoteStudents(
        request(f, [[f.s3, 3]], {
          target: "NEXT",
          toClassId: f.one,
          toSectionId: f.secA,
        }),
      );
      expect(again).toEqual({ ok: true, data: { count: 1 } });
      expect(
        await db.academicSession.count({ where: { name: f.nextName } }),
      ).toBe(1);
      // No session was made current: the working one keeps its flag.
      expect(
        await db.academicSession.count({
          where: { id: { in: [f.sessionId, nextId ?? 0] }, isCurrent: true },
        }),
      ).toBe(0);
    });
  });

  it("refuses a student who already has a class there, and an inactive next session", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const next = await db.academicSession.create({
        data: { name: f.nextName },
      });
      await db.studentEnrollment.create({
        data: { studentId: f.s1.id, sessionId: next.id, ...f.oneA, rollNo: 30 },
      });
      const enrolled = await promoteStudents(
        request(
          f,
          [
            [f.s1, 5],
            [f.s2, 6],
          ],
          { target: "NEXT" },
        ),
      );
      expect(enrolled).toEqual({
        ok: false,
        error: M.listChanged,
        code: "STALE",
      });

      // A roll taken in the next session's class-section.
      const taken = await promoteStudents(
        request(f, [[f.s2, 30]], {
          target: "NEXT",
          toClassId: f.one,
          toSectionId: f.secA,
        }),
      );
      expect(taken).toMatchObject({
        ok: false,
        fieldErrors: {
          [`roll.${f.s2.id}`]: `Roll No 30 is already used in ZZ Int PR One ${f.tag} (ZZ Int PR A ${f.tag})`,
        },
      });

      await db.academicSession.update({
        where: { id: next.id },
        data: { status: "INACTIVE" },
      });
      const closed = await promoteStudents(
        request(f, [[f.s2, 6]], { target: "NEXT" }),
      );
      const message = `Session ${f.nextName} is inactive.`;
      expect(closed).toEqual({
        ok: false,
        error: message,
        fieldErrors: { session: message },
      });
      expect(
        await db.studentPromotion.count({
          where: { studentId: { in: [f.s1.id, f.s2.id] } },
        }),
      ).toBe(0);
    });
  });

  it("one bad roll: nothing saved and no session created", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      const result = await promoteStudents(
        request(
          f,
          [
            [f.s1, 4],
            [f.s2, 4],
          ],
          { target: "NEXT" },
        ),
      );
      expect(result).toMatchObject({ ok: false });
      expect(
        await db.academicSession.count({ where: { name: f.nextName } }),
      ).toBe(0);
      expect(
        await db.studentEnrollment.count({
          where: { studentId: { in: [f.s1.id, f.s2.id] } },
        }),
      ).toBe(2);
    });
  });
});

describe("the history and the class-sections left", () => {
  it("lists the promotions newest first; results of the class-section left stay readable", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      expect(await promotionHistory(f.s1.id)).toEqual([]);
      await promoteStudents(request(f, [[f.s1, 5]]));
      // Make the second one clearly newer.
      await db.studentPromotion.updateMany({
        where: { studentId: f.s1.id },
        data: { promotedAt: new Date("2026-01-01T06:00:00.000Z") },
      });
      await promoteStudents(
        request(f, [[f.s1, 9]], {
          fromClassId: f.two,
          fromSectionId: f.secB,
          toClassId: f.one,
          toSectionId: f.secA,
        }),
      );
      const one = `ZZ Int PR One ${f.tag} (ZZ Int PR A ${f.tag})`;
      const two = `ZZ Int PR Two ${f.tag} (ZZ Int PR B ${f.tag})`;
      const history = await promotionHistory(f.s1.id);
      expect(
        history.map(({ from, to, session, result }) => ({
          from,
          to,
          session,
          result,
        })),
      ).toEqual([
        {
          from: `${two}, Roll 5`,
          to: `${one}, Roll 9`,
          session: f.sessionName,
          result: "PENDING",
        },
        {
          from: `${one}, Roll 1`,
          to: `${two}, Roll 5`,
          session: f.sessionName,
          result: "PASS",
        },
      ]);
      expect(history[1]?.date).toBe("01 Jan 2026");

      // Back in One (A): its own results again; Two (B) is listed as left.
      expect(await studentClassSections(f.s1.id, f.sessionId)).toMatchObject([
        { classId: f.one, sectionId: f.secA, rollNo: 9, current: true },
        { classId: f.two, sectionId: f.secB, rollNo: 5, current: false },
      ]);
    });
  });

  it("after a SAME move the Result tab and the Marksheet keep the class-section left", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db);
      await promoteStudents(request(f, [[f.s1, 5]]));
      const results = await studentResults(f.s1.id, f.sessionId);
      expect(results).toMatchObject([
        {
          examTypeName: "Final Exam",
          leftClassSection: `ZZ Int PR One ${f.tag} (ZZ Int PR A ${f.tag})`,
          sheet: { result: "Pass" },
        },
      ]);
      const exam = await db.examType.findUnique({
        where: { name: "Final Exam" },
      });
      const page = await loadStudentMarksheet(f.s1.userId, f.sessionId, {
        type: String(exam?.id),
      });
      expect(page).toMatchObject({
        marksheet: {
          roll: 1,
          classSection: `ZZ Int PR One ${f.tag} (ZZ Int PR A ${f.tag})`,
          sheet: { result: "Pass" },
        },
      });
    });
  });
});

describe("deletes with promotion history", () => {
  it("a student: the friendly 'has records' message", async () => {
    await rolledBack(async (db) => {
      const f = await fixture(db, { records: false });
      await promoteStudents(request(f, [[f.s1, 5]]));
      expect(await deleteStudent(f.s1.id)).toEqual({
        ok: false,
        error: STUDENT_MESSAGES.hasRecords,
        code: "IN_USE",
      });
    });
  });

  // Committed, not rolled back: no in-use check matches here, so the delete
  // itself runs and the foreign key refuses it (P2003). The class and section
  // resources hold the real client from load time, which would wait for the
  // test transaction's locks.
  it("a class and a section only the history uses: the friendly 'in use' message", async () => {
    current.role = "admin";
    const f = await prisma.$transaction(
      (tx) => fixture(tx, { records: false }),
      { timeout: 30_000 },
    );
    try {
      // Student 5, alone in Two (B), goes to One (A): Two (B) keeps only
      // the history; its Class Setup is then removed.
      expect(
        await promoteStudents(
          request(f, [[f.s5, 9]], {
            fromClassId: f.two,
            fromSectionId: f.secB,
            toClassId: f.one,
            toSectionId: f.secA,
          }),
        ),
      ).toEqual({ ok: true, data: { count: 1 } });
      await prisma.classSetupSection.deleteMany({
        where: { classSetupId: f.setupTwo },
      });
      await prisma.classSetup.deleteMany({ where: { id: f.setupTwo } });
      expect(await deleteClass(f.two)).toEqual({
        ok: false,
        error: "This class has students and can't be deleted.",
        code: "IN_USE",
      });
      expect(await deleteSection(f.secB)).toEqual({
        ok: false,
        error: "This section has students and can't be deleted.",
        code: "IN_USE",
      });
      expect(await prisma.schoolClass.count({ where: { id: f.two } })).toBe(1);
      expect(await prisma.section.count({ where: { id: f.secB } })).toBe(1);
    } finally {
      await removeFixture(f);
    }
  });
});

/** Deletes exactly the records a committed fixture made, newest first. */
async function removeFixture(f: Fixture): Promise<void> {
  const students = [f.s1, f.s2, f.s3, f.s4, f.s5].map((s) => s.id);
  // This test's own history in school_test: the app never deletes one.
  await prisma.studentPromotion.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.studentEnrollment.deleteMany({
    where: { studentId: { in: students } },
  });
  await prisma.student.deleteMany({ where: { id: { in: students } } });
  await prisma.guardian.deleteMany({ where: { id: f.guardian } });
  await prisma.user.deleteMany({
    where: {
      id: {
        in: [
          f.admin,
          f.teacher,
          ...[f.s1, f.s2, f.s3, f.s4, f.s5].map((s) => s.userId),
        ],
      },
    },
  });
  await prisma.classSetupSection.deleteMany({
    where: { classSetupId: { in: [f.setupOne, f.setupTwo] } },
  });
  await prisma.classSetup.deleteMany({
    where: { id: { in: [f.setupOne, f.setupTwo] } },
  });
  await prisma.section.deleteMany({ where: { id: { in: [f.secA, f.secB] } } });
  await prisma.schoolClass.deleteMany({
    where: { id: { in: [f.one, f.two] } },
  });
  await prisma.shift.deleteMany({ where: { id: f.shift } });
  await prisma.academicSession.deleteMany({
    where: { name: { in: [f.sessionName, f.nextName] } },
  });
}

describe("two promotions at the same moment (a double click, two admins)", () => {
  it.each(["SAME", "NEXT"] as const)(
    "%s: the same students are promoted once",
    async (target) => {
      current.role = "admin";
      const f = await prisma.$transaction(
        (tx) => fixture(tx, { records: false }),
        { timeout: 30_000 },
      );
      try {
        const input = request(
          f,
          [
            [f.s1, 5],
            [f.s2, 6],
          ],
          { target },
        );
        const results = await Promise.all([
          promoteStudents(input),
          promoteStudents(input),
        ]);
        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(results.find((result) => !result.ok)).toEqual({
          ok: false,
          error: M.listChanged,
          code: "STALE",
        });
        expect(
          await prisma.studentPromotion.count({
            where: { studentId: { in: [f.s1.id, f.s2.id] } },
          }),
        ).toBe(2);
        expect(
          await prisma.studentEnrollment.count({
            where: { studentId: { in: [f.s1.id, f.s2.id] } },
          }),
        ).toBe(target === "SAME" ? 2 : 4);
        expect(
          await prisma.academicSession.count({ where: { name: f.nextName } }),
        ).toBe(target === "SAME" ? 0 : 1);
      } finally {
        await removeFixture(f);
      }
    },
  );

  it("NEXT for different students: both are promoted, the session is created once", async () => {
    current.role = "admin";
    const f = await prisma.$transaction(
      (tx) => fixture(tx, { records: false }),
      { timeout: 30_000 },
    );
    try {
      const results = await Promise.all([
        promoteStudents(request(f, [[f.s1, 5]], { target: "NEXT" })),
        promoteStudents(request(f, [[f.s2, 6]], { target: "NEXT" })),
      ]);
      expect(results).toEqual([
        { ok: true, data: { count: 1 } },
        { ok: true, data: { count: 1 } },
      ]);
      expect(
        await prisma.academicSession.count({ where: { name: f.nextName } }),
      ).toBe(1);
    } finally {
      await removeFixture(f);
    }
  });
});
