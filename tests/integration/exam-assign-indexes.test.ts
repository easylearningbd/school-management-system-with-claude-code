// exam_assign and exam_assign_part on the real database (school_test): the
// combination index refuses a second assign of the same session, exam type,
// class, section and subject even when the check before the write saw
// nothing (a race), a part title is unique per assign ignoring case, the
// marks keep two decimals exactly, and the foreign keys keep an assign with
// parts and whatever an assign uses from being deleted (the guards' last
// word). Everything happens inside a transaction that is always rolled back.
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

/** A ZZ class with two sections, two subjects and two exam types, in `tx`. */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await tx.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session) throw new Error("school_test needs an academic session");
  const sessionId = session.id;
  const schoolClass = await tx.schoolClass.create({
    data: { name: `ZZ Int Class ${tag}` },
  });
  const sectionA = await tx.section.create({
    data: { name: `ZZ Int A ${tag}` },
  });
  const sectionB = await tx.section.create({
    data: { name: `ZZ Int B ${tag}` },
  });
  const subject = (no: string) =>
    tx.subject.create({
      data: {
        name: `ZZ Int Sub ${no} ${tag}`,
        code: `ZZA${no}${tag}`.slice(0, 20),
        category: "MANDATORY",
        type: "THEORY",
      },
    });
  const sub1 = await subject("1");
  const sub2 = await subject("2");
  const exam1 = await tx.examType.create({
    data: { name: `ZZ Int Exam 1 ${tag}` },
  });
  const exam2 = await tx.examType.create({
    data: { name: `ZZ Int Exam 2 ${tag}` },
  });
  /** An assign with its parts, its total the sum of their marks. */
  function assign(
    over: Partial<{
      examTypeId: number;
      sectionId: number;
      subjectId: number;
    }>,
    parts: { title: string; mark: string }[] = [
      { title: "Written", mark: "100" },
    ],
  ) {
    const total = parts.reduce(
      (sum, part) => sum.plus(part.mark),
      new Prisma.Decimal(0),
    );
    return tx.examAssign.create({
      data: {
        sessionId,
        examTypeId: exam1.id,
        classId: schoolClass.id,
        sectionId: sectionA.id,
        subjectId: sub1.id,
        ...over,
        totalMark: total,
        parts: {
          createMany: {
            data: parts.map((part, index) => ({
              title: part.title,
              mark: part.mark,
              sortOrder: index,
            })),
          },
        },
      },
      include: { parts: { orderBy: { sortOrder: "asc" } } },
    });
  }
  return { assign, schoolClass, sectionA, sectionB, sub1, sub2, exam1, exam2 };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("exam_assign unique index (BR-E2)", () => {
  it("one assign per session, exam type, class, section and subject", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await f.assign({});
      const error = await refusal(f.assign({}));
      expect(prismaCode(error)).toBe("P2002");
      expect(uniqueIndexOf(error)).toBe("uq_exam_assign");
      // Another exam type, section or subject is another assign.
      await f.assign({ examTypeId: f.exam2.id });
      await f.assign({ sectionId: f.sectionB.id });
      await f.assign({ subjectId: f.sub2.id });
    });
  });

  it("a part title is unique per assign, ignoring case", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const error = await refusal(
        f.assign({}, [
          { title: "Written", mark: "70" },
          { title: "WRITTEN", mark: "30" },
        ]),
      );
      expect(uniqueIndexOf(error)).toBe("uq_exam_assign_part_title");
      // The same title in other assigns is fine. (The refused statement
      // left its assign row in this transaction: MariaDB undoes only the
      // failed statement, so the actions write in a transaction of their
      // own, which a refusal ends.)
      await f.assign({ examTypeId: f.exam2.id }, [
        { title: "Written", mark: "70" },
      ]);
      await f.assign({ subjectId: f.sub2.id }, [
        { title: "Written", mark: "70" },
      ]);
    });
  });

  it("keeps the marks and the total to two decimals exactly", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const saved = await f.assign({}, [
        { title: "Written", mark: "33.5" },
        { title: "MCQ", mark: "66.5" },
      ]);
      expect(saved.totalMark.toFixed(2)).toBe("100.00");
      expect(saved.parts.map((p) => [p.title, p.mark.toFixed(2)])).toEqual([
        ["Written", "33.50"],
        ["MCQ", "66.50"],
      ]);
      const max = await f.assign({ subjectId: f.sub2.id }, [
        { title: "Written", mark: "999.99" },
        { title: "MCQ", mark: "0.01" },
      ]);
      expect(max.totalMark.toFixed(2)).toBe("1000.00");
    });
  });
});

describe("exam_assign foreign keys (Restrict)", () => {
  it("keep an assign with parts, and a used session, exam type, class, section and subject", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const saved = await f.assign({});
      const writes = [
        () => tx.examAssign.delete({ where: { id: saved.id } }),
        () => tx.examType.delete({ where: { id: f.exam1.id } }),
        () => tx.schoolClass.delete({ where: { id: f.schoolClass.id } }),
        () => tx.section.delete({ where: { id: f.sectionA.id } }),
        () => tx.subject.delete({ where: { id: f.sub1.id } }),
        () => tx.academicSession.delete({ where: { id: saved.sessionId } }),
      ];
      for (const write of writes) {
        // A refused statement doesn't end a MariaDB transaction.
        expect(prismaCode(await refusal(write()))).toBe("P2003");
      }
      // Parts first, then the assign: the order the delete action uses.
      await tx.examAssignPart.deleteMany({ where: { examAssignId: saved.id } });
      await tx.examAssign.delete({ where: { id: saved.id } });
      await tx.examType.delete({ where: { id: f.exam1.id } });
    });
  });
});
