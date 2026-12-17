// marks_grade on the real database (school_test), through the MariaDB
// driver adapter: a serializable transaction (what the save actions use)
// runs, the point keeps its two decimals exactly, and the name's unique
// index ignores case. Everything happens inside a transaction that is
// always rolled back; the seeded scale is only read.
import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

vi.mock("server-only", () => ({}));
const { prismaCode } = await import("@/lib/crud");

class Rollback extends Error {}

async function rolledBackSerializable(
  work: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<void> {
  await expect(
    prisma.$transaction(
      async (tx) => {
        await work(tx);
        throw new Rollback();
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

describe("marks_grade on school_test", () => {
  it("saves an inactive grade in a serializable transaction, the point exact", async () => {
    const name = `ZZI${Date.now().toString(36)}`.slice(0, 20);
    await rolledBackSerializable(async (tx) => {
      const active = await tx.marksGrade.findMany({
        where: { status: "ACTIVE" },
        select: { id: true },
      });
      expect(active.length).toBeGreaterThan(0);
      const created = await tx.marksGrade.create({
        data: {
          name,
          point: "4.25",
          percentFrom: 75,
          percentUpto: 85,
          status: "INACTIVE",
        },
      });
      const saved = await tx.marksGrade.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(saved.point.toFixed(2)).toBe("4.25");
      expect(saved.remarks).toBeNull();
    });
  });

  it("refuses a second grade with the same name in another case (P2002)", async () => {
    const name = `zzi${Date.now().toString(36)}`.slice(0, 20);
    await rolledBackSerializable(async (tx) => {
      const grade = {
        point: "1.00",
        percentFrom: 1,
        percentUpto: 2,
        status: "INACTIVE" as const,
      };
      await tx.marksGrade.create({ data: { ...grade, name } });
      let error: unknown;
      try {
        await tx.marksGrade.create({
          data: { ...grade, name: name.toUpperCase() },
        });
      } catch (caught) {
        error = caught;
      }
      expect(prismaCode(error)).toBe("P2002");
    });
  });
});
