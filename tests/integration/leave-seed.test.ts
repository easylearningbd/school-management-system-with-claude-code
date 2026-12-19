// The leave defaults (prisma/seed-leave.ts) on the real database
// (school_test): run twice, the second run inserts nothing and leaves every
// row as the first run left it. Everything happens inside a transaction that
// is always rolled back.
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { BASE_LEAVE_TYPES, seedLeaveTypes } from "../../prisma/seed-leave";

class Rollback extends Error {}

describe("the leave seed on school_test", () => {
  it("inserts nothing the second time and changes nothing", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await seedLeaveTypes(tx);
        const first = await tx.leaveType.findMany({ orderBy: { id: "asc" } });
        expect(await seedLeaveTypes(tx)).toBe(0);
        expect(await tx.leaveType.findMany({ orderBy: { id: "asc" } })).toEqual(
          first,
        );
        // Whatever the database held before, the defaults are there now.
        const names = first.map((type) => type.name.toLowerCase());
        for (const type of BASE_LEAVE_TYPES) {
          expect(names).toContain(type.name.toLowerCase());
        }
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
