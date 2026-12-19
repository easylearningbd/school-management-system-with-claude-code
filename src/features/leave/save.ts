// What every leave request save shares (A-42 and S-08): the row locks, the
// overlap check (BR-L3), the leave type check (BR-L2) and the attachment.
//
// Locks: a save's transaction starts with locking reads (SELECT … FOR
// UPDATE): the request's row first when it changes one, then the
// students' rows, in id order. Two saves for one student wait for each
// other, and the overlap check that follows sees what the first one
// committed. An attendance save of Leave locks the same student rows
// (on-leave.ts), so the attendance guard and that save can't pass each
// other either. Nothing is read before the locks: in REPEATABLE READ the
// first plain read fixes what the transaction sees, and it must come after
// the wait.
import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { LEAVE_FILE_LIMIT } from "@/lib/file-type";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import { checkDocument, storeFiles, type StoredFile } from "@/lib/uploads";
import type { DateRange } from "./rules";

type Db = Prisma.TransactionClient;

/**
 * Locks the request's row and returns its student (as last committed), or
 * null when there is no such request.
 */
export async function lockLeaveRequest(
  tx: Db,
  id: number,
): Promise<number | null> {
  const rows = await tx.$queryRaw<
    { studentId: number }[]
  >`SELECT student_id AS studentId FROM leave_request WHERE id = ${id} FOR UPDATE`;
  return rows[0] === undefined ? null : Number(rows[0].studentId);
}

/**
 * Locks the students' rows, in id order so two transactions never hold
 * them the other way round: one save at a time for each student.
 */
export async function lockStudents(
  tx: Db,
  studentIds: readonly number[],
): Promise<void> {
  const ids = [...new Set(studentIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM student WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}

/** Locks the student's row: one save at a time for each student. */
export async function lockStudent(tx: Db, studentId: number): Promise<void> {
  await lockStudents(tx, [studentId]);
}

/**
 * BR-L3: the student's first Pending or Approved request that shares a day
 * with `range`, other than `exceptId` (the request being edited), or null.
 */
export async function findOverlap(
  tx: Db,
  studentId: number,
  range: DateRange,
  exceptId?: number,
): Promise<DateRange | null> {
  const other = await tx.leaveRequest.findFirst({
    where: {
      studentId,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: fromIsoDate(range.end) },
      endDate: { gte: fromIsoDate(range.start) },
      ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
    },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: { startDate: true, endDate: true },
  });
  return (
    other && {
      start: toIsoDate(other.startDate),
      end: toIsoDate(other.endDate),
    }
  );
}

/**
 * BR-L2: a leave type a student's request may use: a Student type that is
 * Active, or the one the request already has (`keptId`) even if it became
 * inactive.
 */
export async function leaveTypeUsable(
  tx: Db,
  leaveTypeId: number,
  keptId: number | null,
): Promise<boolean> {
  const type = await tx.leaveType.findUnique({
    where: { id: leaveTypeId },
    select: { role: true, status: true },
  });
  return (
    type !== null &&
    type.role === "STUDENT" &&
    (type.status === "ACTIVE" || leaveTypeId === keptId)
  );
}

export type StoredAttachment =
  { ok: true; stored: StoredFile | null } | { ok: false; error: string };

/**
 * The chosen attachment, checked again by its whole content (BR-G5: PDF,
 * JPG or PNG, at most 5 MB), then stored on disk. The caller removes it if
 * the save fails.
 */
export async function storeAttachment(
  file: File | undefined,
): Promise<StoredAttachment> {
  if (!file) return { ok: true, stored: null };
  const checked = await checkDocument(file, LEAVE_FILE_LIMIT);
  if (!checked.ok) return { ok: false, error: checked.error };
  const [stored] = await storeFiles([checked.file]);
  return { ok: true, stored: stored ?? null };
}
