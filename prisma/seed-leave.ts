// The leave defaults (PRD A-40, OQ-22): two student leave types, as Leave
// Type 2.png starts with. Base data, seeded on every run and not only with
// SEED_DEMO: a student can't ask for leave without a type. Insert-only
// (CLAUDE.md §2): a type that exists, whatever its description or status
// now, is never changed.
import type { Prisma } from "@/generated/prisma/client";

export const BASE_LEAVE_TYPES = [
  { name: "Student Sick Leave", description: "Student Sick Leave Type" },
  { name: "Emergency Leave", description: null },
] as const;

/** The seed's client, or a transaction's (the integration test rolls back). */
export type LeaveSeedClient = Pick<Prisma.TransactionClient, "leaveType">;

/** Inserts the missing types; returns how many were inserted. */
export async function seedLeaveTypes(db: LeaveSeedClient): Promise<number> {
  const before = await db.leaveType.count();
  // update: {} leaves an existing type as it is; the unique index ignores
  // case, so an existing "emergency leave" counts as "Emergency Leave".
  for (const type of BASE_LEAVE_TYPES) {
    await db.leaveType.upsert({
      where: { name: type.name },
      update: {},
      create: { ...type, role: "STUDENT" },
    });
  }
  return (await db.leaveType.count()) - before;
}
