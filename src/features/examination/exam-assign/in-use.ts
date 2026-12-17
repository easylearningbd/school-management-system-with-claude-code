// BR-G3 for the records an exam assign points at: a class, section, exam
// type or subject with exam assigns (in any session) can't be deleted. The
// foreign keys (onDelete: Restrict) refuse it too; these checks say why
// first, and deleteRecord asks them again after a P2003. Marks Register
// will point at exam_assign the same way.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { AssignedSubject } from "./rules";

export type ExamAssignColumn =
  "classId" | "sectionId" | "examTypeId" | "subjectId";

/** The ids that some exam assign uses in `column`. */
export async function usedInExamAssign(
  column: ExamAssignColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.examAssign.groupBy({
    by: [column],
    where: { [column]: { in: ids } },
  });
  return rows.map((row) => row[column]);
}

/** "This subject is used in exam assigns and can't be deleted." */
export function examAssignInUse(
  column: ExamAssignColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedInExamAssign(column, ids),
    one: `This ${noun} is used in exam assigns and can't be deleted.`,
    many: `Some selected ${plural} are used in exam assigns. Nothing was deleted.`,
  };
}

/**
 * The subjects with exam assigns of a class-section in the session, and its
 * name for messages: Subject Assign may not take them away
 * (assignsLeftBehind).
 */
export async function examAssignsOf(
  db: Prisma.TransactionClient,
  sessionId: number,
  pair: { classId: number; sectionId: number },
): Promise<{ subjects: AssignedSubject[]; classSection: string }> {
  const rows = await db.examAssign.findMany({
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
