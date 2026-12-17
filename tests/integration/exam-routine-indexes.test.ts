// exam_routine and exam_routine_paper on the real database (school_test):
// each BR-R4 rule's unique index refuses its clash even when the check
// before the write saw nothing, uniqueIndexOf names each one, and the
// foreign keys keep a used exam type, slot, room, subject, class or section
// from being deleted (the guards' last word). Everything happens inside a
// transaction that is always rolled back; the Exam time slots are the test
// database's own, only read.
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

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** A ZZ class with two sections, two subjects, two rooms and two exam types, in `tx`. */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const session = await tx.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  const slots = await tx.timeSchedule.findMany({
    where: { type: "EXAM" },
    orderBy: { id: "asc" },
    take: 2,
    select: { id: true },
  });
  const [slot1, slot2] = slots;
  if (!session || !slot1 || !slot2) {
    throw new Error(
      "school_test needs an academic session and two Exam time slots",
    );
  }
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
  const subject = async (no: string) =>
    tx.subject.create({
      data: {
        name: `ZZ Int Sub ${no} ${tag}`,
        code: `ZZI${no}${tag}`.slice(0, 20),
        category: "MANDATORY",
        type: "THEORY",
      },
    });
  const sub1 = await subject("1");
  const sub2 = await subject("2");
  const room1 = await tx.classRoom.create({
    data: { roomNo: `ZZI-${tag}-1`, capacity: 30 },
  });
  const room2 = await tx.classRoom.create({
    data: { roomNo: `ZZI-${tag}-2`, capacity: 30 },
  });
  const exam1 = await tx.examType.create({
    data: { name: `ZZ Int Exam 1 ${tag}` },
  });
  const exam2 = await tx.examType.create({
    data: { name: `ZZ Int Exam 2 ${tag}` },
  });
  /** A routine and its papers, the copies written from the routine (as the actions do). */
  async function routine(
    over: Partial<{
      sectionId: number;
      examTypeId: number;
      examDate: Date;
    }>,
    papers: {
      subjectId: number;
      timeScheduleId: number;
      classRoomId: number;
    }[],
  ) {
    const group = {
      sessionId,
      classId: schoolClass.id,
      sectionId: sectionA.id,
      examTypeId: exam1.id,
      examDate: day("2026-11-22"),
      ...over,
    };
    return tx.examRoutine.create({
      data: {
        ...group,
        papers: {
          createMany: { data: papers.map((paper) => ({ ...paper, ...group })) },
        },
      },
      include: { papers: true },
    });
  }
  return {
    routine,
    schoolClass,
    sectionA,
    sectionB,
    sub1,
    sub2,
    room1,
    room2,
    exam1,
    exam2,
    slot1,
    slot2,
  };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("exam routine unique indexes (BR-R4)", () => {
  it("rule 1: one routine per class-section, exam type and date", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await f.routine({}, []);
      const error = await refusal(f.routine({}, []));
      expect(prismaCode(error)).toBe("P2002");
      expect(uniqueIndexOf(error)).toBe("uq_exam_routine_day");
      // Another date, section or exam type is another routine.
      await f.routine({ examDate: day("2026-11-23") }, []);
      await f.routine({ sectionId: f.sectionB.id }, []);
      await f.routine({ examTypeId: f.exam2.id }, []);
    });
  });

  it("rule 2: a time slot once per routine date", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const error = await refusal(
        f.routine({}, [
          {
            subjectId: f.sub1.id,
            timeScheduleId: f.slot1.id,
            classRoomId: f.room1.id,
          },
          {
            subjectId: f.sub2.id,
            timeScheduleId: f.slot1.id,
            classRoomId: f.room2.id,
          },
        ]),
      );
      expect(uniqueIndexOf(error)).toBe("uq_paper_routine_slot");
    });
  });

  it("rule 3: a subject once per exam, across its dates", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await f.routine({}, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
      const error = await refusal(
        f.routine({ examDate: day("2026-11-23") }, [
          {
            subjectId: f.sub1.id,
            timeScheduleId: f.slot2.id,
            classRoomId: f.room2.id,
          },
        ]),
      );
      expect(uniqueIndexOf(error)).toBe("uq_paper_exam_subject");
      // The same subject in another exam type is fine.
      await f.routine({ examTypeId: f.exam2.id, examDate: day("2026-11-24") }, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
    });
  });

  it("rule 4: a room once per date and slot, across class-sections", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await f.routine({}, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
      const error = await refusal(
        f.routine({ sectionId: f.sectionB.id }, [
          {
            subjectId: f.sub1.id,
            timeScheduleId: f.slot1.id,
            classRoomId: f.room1.id,
          },
        ]),
      );
      expect(uniqueIndexOf(error)).toBe("uq_paper_room_slot");
    });
  });

  it("rule 5: a class-section sits one paper per date and slot, across exam types", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await f.routine({}, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
      const error = await refusal(
        f.routine({ examTypeId: f.exam2.id }, [
          {
            subjectId: f.sub2.id,
            timeScheduleId: f.slot1.id,
            classRoomId: f.room2.id,
          },
        ]),
      );
      expect(uniqueIndexOf(error)).toBe("uq_paper_class_slot");
    });
  });

  it("an edit that changes the date rewrites the papers' copies (replace in one transaction)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const saved = await f.routine({}, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
        {
          subjectId: f.sub2.id,
          timeScheduleId: f.slot2.id,
          classRoomId: f.room2.id,
        },
      ]);
      const examDate = day("2026-11-25");
      await tx.examRoutinePaper.deleteMany({
        where: { examRoutineId: saved.id },
      });
      await tx.examRoutine.update({
        where: { id: saved.id },
        data: {
          examDate,
          papers: {
            createMany: {
              data: [
                {
                  subjectId: f.sub1.id,
                  timeScheduleId: f.slot2.id,
                  classRoomId: f.room1.id,
                  sessionId: saved.sessionId,
                  classId: saved.classId,
                  sectionId: saved.sectionId,
                  examTypeId: saved.examTypeId,
                  examDate,
                },
              ],
            },
          },
        },
      });
      const papers = await tx.examRoutinePaper.findMany({
        where: { examRoutineId: saved.id },
      });
      expect(
        papers.map((p) => [p.subjectId, p.timeScheduleId, p.examDate]),
      ).toEqual([[f.sub1.id, f.slot2.id, examDate]]);
      // The old date's room and slot are free again.
      await f.routine({ sectionId: f.sectionB.id }, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
    });
  });
});

describe("exam routine foreign keys (Restrict)", () => {
  it("keep a routine with papers, and a used exam type, slot, room, subject, class and section", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const saved = await f.routine({}, [
        {
          subjectId: f.sub1.id,
          timeScheduleId: f.slot1.id,
          classRoomId: f.room1.id,
        },
      ]);
      const writes = [
        () => tx.examRoutine.delete({ where: { id: saved.id } }),
        () => tx.examType.delete({ where: { id: f.exam1.id } }),
        () => tx.timeSchedule.delete({ where: { id: f.slot1.id } }),
        () => tx.classRoom.delete({ where: { id: f.room1.id } }),
        () => tx.subject.delete({ where: { id: f.sub1.id } }),
        () => tx.section.delete({ where: { id: f.sectionA.id } }),
        () => tx.schoolClass.delete({ where: { id: f.schoolClass.id } }),
      ];
      for (const write of writes) {
        // MariaDB checks the key before writing: the refused statement
        // changes nothing, so the transaction goes on.
        expect(prismaCode(await refusal(write()))).toBe("P2003");
      }
    });
  });
});
