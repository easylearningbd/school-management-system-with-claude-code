// Account rules that need the database, shared by the sign-in hook
// (lib/auth.ts) and the pages (lib/permissions.ts). Kept apart from
// lib/auth.ts so they can be tested without starting Better Auth.
// No "server-only" import: lib/auth.ts loads this, and the Better Auth CLI
// and the seed script load lib/auth.ts outside Next.js (see lib/db.ts).
import { prisma } from "@/lib/db";

/**
 * BR-P6: whether the user's own record (a student's student row, a
 * teacher's staff row) is set to Inactive. Users without one stay as they
 * are: self-registered students, teachers made by the seed, and admins.
 */
export async function isInactiveAccount(
  userId: string,
  role: string,
): Promise<boolean> {
  const record = await ownRecord(userId, role);
  return record?.status === "INACTIVE";
}

/**
 * Whether the user was given the default password and must choose a new
 * one before any other page opens (PRD §3.5; OQ-23, OQ-24): a student's or
 * a teacher's record says so. False for users without one.
 */
export async function mustReplacePassword(
  userId: string,
  role: string,
): Promise<boolean> {
  const record = await ownRecord(userId, role);
  return record?.mustChangePassword ?? false;
}

/**
 * Whether a teacher's name, phone and date of birth come from their staff
 * row (A-48), so only the school office changes them, not My Profile (T-16).
 */
export async function hasStaffRecord(
  userId: string,
  role: string,
): Promise<boolean> {
  if (role !== "teacher") return false;
  const staff = await prisma.staff.findUnique({
    where: { userId },
    select: { id: true },
  });
  return staff !== null;
}

type OwnRecord = { status: "ACTIVE" | "INACTIVE"; mustChangePassword: boolean };

function ownRecord(userId: string, role: string): Promise<OwnRecord | null> {
  const where = { userId };
  const select = { status: true, mustChangePassword: true } as const;
  if (role === "student") return prisma.student.findUnique({ where, select });
  if (role === "teacher") return prisma.staff.findUnique({ where, select });
  return Promise.resolve(null);
}
