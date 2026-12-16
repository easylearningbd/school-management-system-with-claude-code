// Who a teacher dropdown offers (Department ▸ Select Manager, Subject
// Assign) now that staff can be made inactive (A-48, BR-P6, BR-P7). Pure:
// the queries, the server actions' rules and the unit tests share it.
import type { Prisma } from "@/generated/prisma/client";
import type { RecordStatusValue } from "@/lib/record";

/**
 * BR-P7 (OQ-23): every staff member is a teacher, and every teacher user
 * is staff (seeded teachers get their staff row at their first edit).
 */
export const STAFF_ROLE = "teacher";

/**
 * The teachers a dropdown offers: those without a staff row (made by the
 * seed) or with an active one, and the `kept` ones the record being edited
 * already has, which the dropdown shows as "Name (Inactive)".
 */
export function offeredTeachers(
  kept: readonly string[] = [],
): Prisma.UserWhereInput {
  return {
    role: STAFF_ROLE,
    OR: [
      { staff: { is: null } },
      { staff: { is: { status: "ACTIVE" } } },
      ...(kept.length > 0 ? [{ id: { in: [...kept] } }] : []),
    ],
  };
}

/** What the server knows of a chosen teacher. */
export type TeacherAccount = {
  role: string;
  /** The staff row's status; null without one. */
  staffStatus: RecordStatusValue | null;
};

/**
 * Whether a chosen user can be saved as a teacher: a teacher account that
 * isn't inactive staff, unless the record already had them (`kept`).
 */
export function isOfferedTeacher(
  account: TeacherAccount | null | undefined,
  kept: boolean,
): boolean {
  if (account?.role !== STAFF_ROLE) return false;
  return account.staffStatus !== "INACTIVE" || kept;
}
