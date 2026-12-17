// The examination defaults (prisma/seed-exam.ts) on the real database
// (school_test): run twice, the second run inserts nothing and leaves every
// row as the first run left it. Everything happens inside a transaction that
// is always rolled back.
import { describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { BASE_EXAM_TYPES, seedExamSetup } from "../../prisma/seed-exam";

class Rollback extends Error {}

async function snapshot(tx: Prisma.TransactionClient) {
  const [examTypes, marksGrades, settings] = await Promise.all([
    tx.examType.findMany({ orderBy: { id: "asc" } }),
    tx.marksGrade.findMany({ orderBy: { id: "asc" } }),
    tx.setting.findMany({ orderBy: { key: "asc" } }),
  ]);
  return { examTypes, marksGrades, settings };
}

describe("the examination seed on school_test", () => {
  it("inserts nothing the second time and changes nothing", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await seedExamSetup(tx);
        const first = await snapshot(tx);
        expect(await seedExamSetup(tx)).toEqual({
          examTypes: 0,
          marksGrades: 0,
          settings: 0,
        });
        expect(await snapshot(tx)).toEqual(first);

        // Whatever the database held before, the defaults are there now.
        const names = first.examTypes.map((type) => type.name.toLowerCase());
        for (const name of BASE_EXAM_TYPES) {
          expect(names).toContain(name.toLowerCase());
        }
        expect(first.marksGrades.length).toBeGreaterThan(0);
        expect(first.settings.map((s) => s.key)).toContain("exam_pass_mark");
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
