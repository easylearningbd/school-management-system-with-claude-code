// marks_register, marks_register_entry and marks_register_entry_part on the
// real database (school_test): one register per exam assign even when the
// check before the write saw none (a race, BR-E3), one entry per student per
// register, one mark per part per entry, marks kept to two decimals exactly,
// and the foreign keys (Restrict) keep a register with entries, an entry with
// parts, an assign with a register, a part with marks and a student with
// marks from being deleted (the guards' last word). Everything happens inside
// a transaction that is always rolled back.
import { afterAll, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

// crud.ts (uniqueIndexOf, prismaCode) is server-only.
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { prismaCode, uniqueIndexOf } = await import("@/lib/crud");

class Rollback extends Error {}

/** Runs `work` in a transaction and undoes everything it wrote. */
async function rolledBack(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(async (tx) => {
      await work(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

/** The error a write throws, or a failure when it succeeds. */
async function refusal(write: Promise<unknown>): Promise<unknown> {
  try {
    await write;
  } catch (error) {
    return error;
  }
  throw new Error("the database accepted the write");
}

/**
 * A ZZ exam assign (Written 70 + MCQ 30) and two ZZ students, in `tx`. The
 * students need a login user and a guardian; nothing else.
 */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await tx.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const schoolClass = await tx.schoolClass.create({
    data: { name: `ZZ Int Class ${tag}` },
  });
  const section = await tx.section.create({
    data: { name: `ZZ Int A ${tag}` },
  });
  const subject = await tx.subject.create({
    data: {
      name: `ZZ Int Sub ${tag}`,
      code: `ZZM${tag}`.slice(0, 20),
      category: "MANDATORY",
      type: "THEORY",
    },
  });
  const examType = await tx.examType.create({
    data: { name: `ZZ Int Exam ${tag}` },
  });
  const assign = await tx.examAssign.create({
    data: {
      sessionId: session.id,
      examTypeId: examType.id,
      classId: schoolClass.id,
      sectionId: section.id,
      subjectId: subject.id,
      totalMark: "100",
      parts: {
        createMany: {
          data: [
            { title: "Written", mark: "70", sortOrder: 0 },
            { title: "MCQ", mark: "30", sortOrder: 1 },
          ],
        },
      },
    },
    include: { parts: { orderBy: { sortOrder: "asc" } } },
  });
  const guardian = await tx.guardian.create({
    data: {
      name: `ZZ Int Guardian ${tag}`,
      phone: `+880${tag.length}${Date.now() % 1e8}`,
      phoneDigits: `880${Date.now() % 1e9}${Math.floor(Math.random() * 1e3)}`,
    },
  });
  async function student(no: number) {
    const user = await tx.user.create({
      data: {
        id: `zz-int-${tag}-${no}`,
        name: `ZZ Int Student ${no}`,
        email: `zz-int-${tag}-${no}@school.test`,
      },
    });
    return tx.student.create({
      data: {
        userId: user.id,
        admissionNo: `ZZI${tag}${no}`.slice(0, 20),
        firstName: "ZZ Int",
        lastName: `Student ${no}`,
        dateOfBirth: new Date("2015-01-01"),
        admissionDate: new Date("2026-01-01"),
        guardianId: guardian.id,
      },
    });
  }
  const student1 = await student(1);
  const student2 = await student(2);
  const [written, mcq] = assign.parts;
  if (!written || !mcq) throw new Error("the assign has two parts");
  return { sessionId: session.id, assign, written, mcq, student1, student2 };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("marks_register unique indexes (BR-E3)", () => {
  it("one register per exam assign, also when a check saw none", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const data = { sessionId: f.sessionId, examAssignId: f.assign.id };
      await tx.marksRegister.create({ data });
      const error = await refusal(tx.marksRegister.create({ data }));
      expect(prismaCode(error)).toBe("P2002");
      expect(uniqueIndexOf(error)).toBe("uq_marks_register_assign");
    });
  });

  it("one entry per student per register, one mark per part per entry", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const register = await tx.marksRegister.create({
        data: { sessionId: f.sessionId, examAssignId: f.assign.id },
      });
      const entry = await tx.marksRegisterEntry.create({
        data: {
          marksRegisterId: register.id,
          studentId: f.student1.id,
          obtainedTotal: "85",
        },
      });
      const again = await refusal(
        tx.marksRegisterEntry.create({
          data: {
            marksRegisterId: register.id,
            studentId: f.student1.id,
            obtainedTotal: "0",
            isAbsent: true,
          },
        }),
      );
      expect(uniqueIndexOf(again)).toBe("uq_marks_entry_student");
      await tx.marksRegisterEntryPart.create({
        data: { entryId: entry.id, examAssignPartId: f.written.id, mark: "60" },
      });
      const twice = await refusal(
        tx.marksRegisterEntryPart.create({
          data: {
            entryId: entry.id,
            examAssignPartId: f.written.id,
            mark: "61",
          },
        }),
      );
      expect(uniqueIndexOf(twice)).toBe("uq_marks_entry_part");
    });
  });

  it("keeps marks to two decimals exactly; Absent defaults to false", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const register = await tx.marksRegister.create({
        data: { sessionId: f.sessionId, examAssignId: f.assign.id },
      });
      const entry = await tx.marksRegisterEntry.create({
        data: {
          marksRegisterId: register.id,
          studentId: f.student1.id,
          obtainedTotal: "99.99",
          parts: {
            createMany: {
              data: [
                { examAssignPartId: f.written.id, mark: "69.99" },
                { examAssignPartId: f.mcq.id, mark: "30" },
              ],
            },
          },
        },
        include: { parts: { orderBy: { id: "asc" } } },
      });
      expect(entry.isAbsent).toBe(false);
      expect(entry.obtainedTotal.toFixed(2)).toBe("99.99");
      expect(entry.parts.map((part) => part.mark.toFixed(2))).toEqual([
        "69.99",
        "30.00",
      ]);
    });
  });
});

describe("marks_register foreign keys (Restrict)", () => {
  it("keep a register with entries, an entry with parts, the assign, its parts and the student", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const register = await tx.marksRegister.create({
        data: { sessionId: f.sessionId, examAssignId: f.assign.id },
      });
      const entry = await tx.marksRegisterEntry.create({
        data: {
          marksRegisterId: register.id,
          studentId: f.student1.id,
          obtainedTotal: "85",
          parts: {
            createMany: {
              data: [
                { examAssignPartId: f.written.id, mark: "60" },
                { examAssignPartId: f.mcq.id, mark: "25" },
              ],
            },
          },
        },
      });
      const writes = [
        () => tx.marksRegister.delete({ where: { id: register.id } }),
        () => tx.marksRegisterEntry.delete({ where: { id: entry.id } }),
        () => tx.examAssignPart.delete({ where: { id: f.written.id } }),
        () => tx.examAssign.delete({ where: { id: f.assign.id } }),
        () => tx.student.delete({ where: { id: f.student1.id } }),
      ];
      for (const write of writes) {
        // A refused statement doesn't end a MariaDB transaction.
        expect(prismaCode(await refusal(write()))).toBe("P2003");
      }
      // The assign: its parts first (refused while they have marks).
      expect(
        prismaCode(
          await refusal(
            tx.examAssignPart.deleteMany({
              where: { examAssignId: f.assign.id },
            }),
          ),
        ),
      ).toBe("P2003");
      // Parts, entries, register: the order the delete action uses.
      await tx.marksRegisterEntryPart.deleteMany({
        where: { entryId: entry.id },
      });
      await tx.marksRegisterEntry.deleteMany({
        where: { marksRegisterId: register.id },
      });
      await tx.marksRegister.delete({ where: { id: register.id } });
      // Then the student without marks can go.
      await tx.student.delete({ where: { id: f.student2.id } });
    });
  });
});
