// BR-G3 for the records attendance points at: a class or section with
// daily or subject attendance, or a subject with subject attendance (in any
// session), can't be deleted. The foreign keys (onDelete: Restrict) refuse
// it too; these checks say why first, and deleteRecord asks them again
// after a P2003. Subject Assign has no foreign key from subject_attendance,
// so its check (subjectAttendanceOf) is the guard.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { classSectionText, type SubjectWithAttendance } from "./rules";

type ClassSectionColumn = "classId" | "sectionId";

/** The class or section ids that daily or subject attendance uses. */
async function classSectionsInAttendance(
  column: ClassSectionColumn,
  ids: number[],
): Promise<number[]> {
  const where = { [column]: { in: ids } };
  const [daily, bySubject] = await Promise.all([
    prisma.attendance.groupBy({ by: [column], where }),
    prisma.subjectAttendance.groupBy({ by: [column], where }),
  ]);
  return [...new Set([...daily, ...bySubject].map((row) => row[column]))];
}

/** The subject ids that subject attendance uses. */
async function subjectsInAttendance(ids: number[]): Promise<number[]> {
  const rows = await prisma.subjectAttendance.groupBy({
    by: ["subjectId"],
    where: { subjectId: { in: ids } },
  });
  return rows.map((row) => row.subjectId);
}

/** "This class is used in attendance and can't be deleted." */
export function attendanceInUse(
  column: ClassSectionColumn | "subjectId",
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) =>
      column === "subjectId"
        ? subjectsInAttendance(ids)
        : classSectionsInAttendance(column, ids),
    one: `This ${noun} is used in attendance and can't be deleted.`,
    many: `Some selected ${plural} are used in attendance. Nothing was deleted.`,
  };
}

/**
 * The subjects with subject attendance of a class-section in the session,
 * and its name for messages: Subject Assign may not take them away
 * (subjectAttendanceLeftBehind).
 */
export async function subjectAttendanceOf(
  db: Prisma.TransactionClient,
  sessionId: number,
  pair: { classId: number; sectionId: number },
): Promise<{ subjects: SubjectWithAttendance[]; classSection: string }> {
  const rows = await db.subjectAttendance.findMany({
    where: { sessionId, classId: pair.classId, sectionId: pair.sectionId },
    distinct: ["subjectId"],
    select: {
      subjectId: true,
      subject: { select: { name: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  });
  const [first] = rows;
  return {
    subjects: rows.map((row) => ({
      subjectId: row.subjectId,
      subjectName: row.subject.name,
    })),
    classSection: first
      ? classSectionText(first.class.name, first.section.name)
      : "",
  };
}
