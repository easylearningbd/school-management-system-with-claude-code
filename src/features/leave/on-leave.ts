// Approved leave in attendance (BR-T5, OQ-22): who is on leave on a date,
// for the entry grids' "On Leave" rows; the attendance save's check that
// Leave is chosen only for them; and the leave request actions' guard that
// keeps the approved leave under saved Leave attendance. Approved leave
// never writes attendance itself.
//
// Both sides lock the student rows first (save.ts): a save of Leave and a
// change to that leave wait for each other, so neither can slip past the
// other's check.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import type { DateRange } from "./rules";
import { lockStudents } from "./save";

type Db = Pick<Prisma.TransactionClient, "leaveRequest">;

/** The students among `studentIds` an APPROVED request covers on `date`. */
export async function studentsOnLeave(
  db: Db,
  studentIds: readonly number[],
  date: Date,
): Promise<Set<number>> {
  if (studentIds.length === 0) return new Set();
  const requests = await db.leaveRequest.findMany({
    where: {
      studentId: { in: [...studentIds] },
      status: "APPROVED",
      startDate: { lte: date },
      endDate: { gte: date },
    },
    select: { studentId: true },
  });
  return new Set(requests.map((request) => request.studentId));
}

/**
 * The attendance save, inside its transaction and before anything else is
 * read: locks the rows of the students it marks Leave and returns those not
 * on approved leave on `date`.
 */
export async function notOnLeave(
  tx: Prisma.TransactionClient,
  studentIds: readonly number[],
  date: Date,
): Promise<number[]> {
  if (studentIds.length === 0) return [];
  await lockStudents(tx, studentIds);
  const onLeave = await studentsOnLeave(tx, studentIds, date);
  return studentIds.filter((id) => !onLeave.has(id));
}

/**
 * The attendance guard, after the request's and the student's locks: the
 * first date in `ranges` with Leave attendance of the student, daily or
 * subject, as "2026-12-21"; null when there is none.
 */
export async function firstLeaveAttendance(
  tx: Prisma.TransactionClient,
  studentId: number,
  ranges: readonly DateRange[],
): Promise<string | null> {
  if (ranges.length === 0) return null;
  const where = {
    studentId,
    status: "LEAVE" as const,
    OR: ranges.map((range) => ({
      date: { gte: fromIsoDate(range.start), lte: fromIsoDate(range.end) },
    })),
  };
  const daily = await tx.attendance.findFirst({
    where,
    orderBy: { date: "asc" },
    select: { date: true },
  });
  const subject = await tx.subjectAttendance.findFirst({
    where,
    orderBy: { date: "asc" },
    select: { date: true },
  });
  const dates = [daily?.date, subject?.date]
    .filter((date): date is Date => date !== undefined)
    .map(toIsoDate)
    .sort();
  return dates[0] ?? null;
}
