// S-02 listStudentSubjects on the real database (school_test): the subjects
// of the student's own class-section only, by code; inactive subjects and an
// inactive assign left out; an assign of another session ignored; a student
// with no enrollment in the session gets null. Everything happens inside a
// transaction that is always rolled back; the query reads through it
// (@/lib/db is pointed at the transaction while a test runs).
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";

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
const { listStudentSubjects } =
  await import("@/features/academic/student-subjects/queries");

class Rollback extends Error {}

/** Runs `work` in a transaction the query reads through, and undoes it all. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(async (tx) => {
      current.tx = tx;
      try {
        await work(tx);
      } finally {
        current.tx = null;
      }
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

/**
 * ZZ A: Sub 1 (Theory, …102, teacher 1) + Sub 2 (Practical, …101, teacher
 * 2) + Sub 4 (Inactive); ZZ B: Sub 3 (…103, teacher 1). A student in each
 * section and one without an enrollment in the session.
 */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const sessions = await tx.academicSession.findMany({
    orderBy: { id: "asc" },
    take: 2,
    select: { id: true },
  });
  const [session, otherSession] = sessions;
  if (!session || !otherSession) {
    throw new Error("school_test needs two academic sessions");
  }
  const schoolClass = await tx.schoolClass.create({
    data: { name: `ZZ Int SS Class ${tag}` },
  });
  const secA = await tx.section.create({ data: { name: `ZZ Int A ${tag}` } });
  const secB = await tx.section.create({ data: { name: `ZZ Int B ${tag}` } });
  const subject = (n: number, code: string, type: "THEORY" | "PRACTICAL") =>
    tx.subject.create({
      data: {
        name: `ZZ Int Sub ${n} ${tag}`,
        code: `ZZI${tag}${code}`.slice(0, 20),
        category: "MANDATORY",
        type,
      },
    });
  const sub1 = await subject(1, "102", "THEORY");
  const sub2 = await subject(2, "101", "PRACTICAL");
  const sub3 = await subject(3, "103", "THEORY");
  const sub4 = await subject(4, "100", "THEORY");
  await tx.subject.update({
    where: { id: sub4.id },
    data: { status: "INACTIVE" },
  });
  const user = (id: string, role: string) =>
    tx.user.create({
      data: {
        id: `zz-int-ss-${tag}-${id}`,
        name: `ZZ Int ${id} ${tag}`,
        email: `zz-int-ss-${tag}-${id}@school.test`,
        role,
      },
    });
  const teacher1 = await user("t1", "teacher");
  const teacher2 = await user("t2", "teacher");
  const assign = (
    sessionId: number,
    sectionId: number,
    items: { subjectId: number; teacherId: string }[],
  ) =>
    tx.subjectAssign.create({
      data: {
        sessionId,
        classId: schoolClass.id,
        sectionId,
        items: { createMany: { data: items } },
      },
    });
  const assignA = await assign(session.id, secA.id, [
    { subjectId: sub1.id, teacherId: teacher1.id },
    { subjectId: sub2.id, teacherId: teacher2.id },
    { subjectId: sub4.id, teacherId: teacher1.id },
  ]);
  await assign(session.id, secB.id, [
    { subjectId: sub3.id, teacherId: teacher1.id },
  ]);
  // Another session's assign of ZZ A: never listed for this session.
  await assign(otherSession.id, secA.id, [
    { subjectId: sub3.id, teacherId: teacher2.id },
  ]);

  const guardian = await tx.guardian.create({
    data: {
      name: `ZZ Int SS Guardian ${tag}`,
      phone: `+880${tag.length}${Date.now() % 1e8}`,
      phoneDigits: `880${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });
  async function student(no: number, sectionId: number | null) {
    const login = await user(`s${no}`, "student");
    const created = await tx.student.create({
      data: {
        userId: login.id,
        admissionNo: `ZZI${tag}S${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Student ${no}`,
        dateOfBirth: new Date("2015-01-01"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
      },
    });
    if (sectionId !== null) {
      await tx.studentEnrollment.create({
        data: {
          studentId: created.id,
          sessionId: session.id,
          classId: schoolClass.id,
          sectionId,
          rollNo: no,
        },
      });
    }
    return login;
  }
  const inA = await student(1, secA.id);
  const inB = await student(2, secB.id);
  const nowhere = await student(3, null);
  return {
    sessionId: session.id,
    otherSessionId: otherSession.id,
    assignA,
    sub1,
    sub2,
    sub3,
    teacher1,
    teacher2,
    inA,
    inB,
    nowhere,
  };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("listStudentSubjects (S-02)", () => {
  it("lists the student's own class-section only, by code, with each teacher", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      expect(await listStudentSubjects(f.inA.id, f.sessionId)).toEqual([
        {
          sl: 1,
          name: f.sub2.name,
          code: f.sub2.code,
          typeLabel: "Practical",
          teacherName: f.teacher2.name,
          teacherEmail: f.teacher2.email,
        },
        {
          sl: 2,
          name: f.sub1.name,
          code: f.sub1.code,
          typeLabel: "Theory",
          teacherName: f.teacher1.name,
          teacherEmail: f.teacher1.email,
        },
      ]);
      expect(
        (await listStudentSubjects(f.inB.id, f.sessionId))?.map((r) => r.name),
      ).toEqual([f.sub3.name]);
    });
  });

  it("leaves out an inactive subject, then everything when the assign is inactive", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await tx.subject.update({
        where: { id: f.sub2.id },
        data: { status: "INACTIVE" },
      });
      expect(
        (await listStudentSubjects(f.inA.id, f.sessionId))?.map((r) => r.name),
      ).toEqual([f.sub1.name]);
      await tx.subjectAssign.update({
        where: { id: f.assignA.id },
        data: { status: "INACTIVE" },
      });
      expect(await listStudentSubjects(f.inA.id, f.sessionId)).toEqual([]);
    });
  });

  it("is null for a student without an enrollment in the session", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      expect(await listStudentSubjects(f.nowhere.id, f.sessionId)).toBeNull();
      // Enrolled in this session only: another session has nothing for them.
      expect(await listStudentSubjects(f.inA.id, f.otherSessionId)).toBeNull();
      // A teacher's login is no student.
      expect(await listStudentSubjects(f.teacher1.id, f.sessionId)).toBeNull();
    });
  });
});
