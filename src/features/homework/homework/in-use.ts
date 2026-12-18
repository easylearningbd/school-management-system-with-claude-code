// BR-G3 for the records a homework points at: a class, section or subject
// with homework (in any session) can't be deleted. The foreign keys
// (onDelete: Restrict) refuse it too; these checks say why first, and
// deleteRecord asks them again after a P2003. Class Setup and Subject
// Assign have no foreign key from homework, so their checks are the guard.
import "server-only";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { SubjectWithHomework } from "../rules";

export type HomeworkColumn = "classId" | "sectionId" | "subjectId";

/** The ids that some homework uses in `column`. */
export async function usedInHomework(
  column: HomeworkColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.homework.groupBy({
    by: [column],
    where: { [column]: { in: ids } },
  });
  return rows.map((row) => row[column]);
}

/** "This subject is used in homework and can't be deleted." */
export function homeworkInUse(
  column: HomeworkColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedInHomework(column, ids),
    one: `This ${noun} is used in homework and can't be deleted.`,
    many: `Some selected ${plural} are used in homework. Nothing was deleted.`,
  };
}

/**
 * The subjects with homework of a class-section in the session, and its
 * name for messages: Subject Assign may not take them away
 * (homeworkLeftBehind).
 */
export async function homeworkSubjectsOf(
  db: Prisma.TransactionClient,
  sessionId: number,
  pair: { classId: number; sectionId: number },
): Promise<{ subjects: SubjectWithHomework[]; classSection: string }> {
  const rows = await db.homework.findMany({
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
      ? classSectionName(first.class.name, first.section.name)
      : "",
  };
}
