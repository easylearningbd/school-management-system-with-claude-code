// class_routine on the real database (school_test): the three unique indexes
// refuse a second period at a slot (BR-R2) even when the check before the
// write saw nothing, uniqueIndexOf names each one, and the foreign keys keep
// a used slot, room or subject from being deleted (the guards' last word).
// Everything happens inside a transaction that is always rolled back; the
// time slots are the test database's own, only read.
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

/** Two ZZ class-sections, two teachers, a subject and two rooms, in `tx`. */
async function fixture(tx: Prisma.TransactionClient) {
  const tag = `${Date.now().toString(36)}`;
  const session = await tx.academicSession.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  const slot = await tx.timeSchedule.findFirst({
    where: { type: "CLASS" },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!session || !slot) {
    throw new Error(
      "school_test needs an academic session and a Class time slot",
    );
  }
  const schoolClass = await tx.schoolClass.create({
    data: { name: `ZZ Int Class ${tag}` },
  });
  const [sectionA, sectionB] = await Promise.all(
    ["A", "B"].map((name) =>
      tx.section.create({ data: { name: `ZZ Int ${name} ${tag}` } }),
    ),
  );
  const subject = await tx.subject.create({
    data: {
      name: `ZZ Int Sub ${tag}`,
      code: `ZZI${tag}`.slice(0, 20),
      category: "MANDATORY",
      type: "THEORY",
    },
  });
  const [room1, room2] = await Promise.all(
    ["1", "2"].map((no) =>
      tx.classRoom.create({
        data: { roomNo: `ZZI-${tag}-${no}`, capacity: 30 },
      }),
    ),
  );
  const [teacher1, teacher2] = await Promise.all(
    ["1", "2"].map((no) =>
      tx.user.create({
        data: {
          id: `zz-int-${tag}-${no}`,
          name: `ZZ Int Teacher ${no}`,
          email: `zz-int-${tag}-${no}@school.test`,
          role: "teacher",
        },
      }),
    ),
  );
  if (!sectionA || !sectionB || !room1 || !room2 || !teacher1 || !teacher2) {
    throw new Error("fixture rows missing");
  }
  const period = {
    sessionId: session.id,
    classId: schoolClass.id,
    sectionId: sectionA.id,
    day: "SUN" as const,
    timeScheduleId: slot.id,
    subjectId: subject.id,
    teacherId: teacher1.id,
    classRoomId: room1.id,
  };
  return { period, sectionB, room2, teacher2, slot, subject, room1 };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("class_routine unique indexes (BR-R2)", () => {
  it("refuse a second period of the class-section at a slot", async () => {
    await rolledBack(async (tx) => {
      const { period, room2, teacher2 } = await fixture(tx);
      await tx.classRoutine.create({ data: period });
      const error = await refusal(
        tx.classRoutine.create({
          data: { ...period, teacherId: teacher2.id, classRoomId: room2.id },
        }),
      );
      expect(prismaCode(error)).toBe("P2002");
      expect(uniqueIndexOf(error)).toBe("uq_routine_class_slot");
    });
  });

  it("refuse a teacher in two places at once", async () => {
    await rolledBack(async (tx) => {
      const { period, sectionB, room2 } = await fixture(tx);
      await tx.classRoutine.create({ data: period });
      const error = await refusal(
        tx.classRoutine.create({
          data: { ...period, sectionId: sectionB.id, classRoomId: room2.id },
        }),
      );
      expect(uniqueIndexOf(error)).toBe("uq_routine_teacher_slot");
    });
  });

  it("refuse a room used twice at once", async () => {
    await rolledBack(async (tx) => {
      const { period, sectionB, teacher2 } = await fixture(tx);
      await tx.classRoutine.create({ data: period });
      const error = await refusal(
        tx.classRoutine.create({
          data: { ...period, sectionId: sectionB.id, teacherId: teacher2.id },
        }),
      );
      expect(uniqueIndexOf(error)).toBe("uq_routine_room_slot");
    });
  });

  it("allow the same slot on another day, and a move onto a free cell", async () => {
    await rolledBack(async (tx) => {
      const { period } = await fixture(tx);
      const first = await tx.classRoutine.create({ data: period });
      await tx.classRoutine.create({ data: { ...period, day: "MON" } });
      await tx.classRoutine.update({
        where: { id: first.id },
        data: { day: "TUE" },
      });
      expect(
        await tx.classRoutine.count({ where: { classId: period.classId } }),
      ).toBe(2);
    });
  });

  it("refuse a whole Add page save when one row clashes (createMany is all or nothing)", async () => {
    await rolledBack(async (tx) => {
      const { period, sectionB, room2 } = await fixture(tx);
      await tx.classRoutine.create({
        data: { ...period, sectionId: sectionB.id, day: "WED" },
      });
      const error = await refusal(
        tx.classRoutine.createMany({
          data: [
            { ...period, day: "THU" },
            { ...period, day: "WED", classRoomId: room2.id },
          ],
        }),
      );
      expect(uniqueIndexOf(error)).toBe("uq_routine_teacher_slot");
      expect(
        await tx.classRoutine.count({
          where: { classId: period.classId, sectionId: period.sectionId },
        }),
      ).toBe(0);
    });
  });
});

describe("class_routine foreign keys (Restrict)", () => {
  it("keep a used room, subject and teacher from being deleted", async () => {
    await rolledBack(async (tx) => {
      const { period, subject, room1 } = await fixture(tx);
      await tx.classRoutine.create({ data: period });
      for (const write of [
        tx.classRoom.delete({ where: { id: room1.id } }),
        tx.subject.delete({ where: { id: subject.id } }),
        tx.user.delete({ where: { id: period.teacherId } }),
      ]) {
        expect(prismaCode(await refusal(write))).toBe("P2003");
      }
    });
  });
});
