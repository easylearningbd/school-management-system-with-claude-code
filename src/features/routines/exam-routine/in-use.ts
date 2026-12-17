// BR-G3 for the records an exam routine points at: a class, section, exam
// type, time slot, subject or room in an exam routine (in any session) can't
// be deleted. The foreign keys (onDelete: Restrict) refuse it too; these
// checks say why first, and deleteRecord asks them again after a P2003.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { classSectionName } from "../class-routine/rules";
import type { AssignedPaper } from "./rules";

/** The columns of exam_routine (the date's class, section and exam type). */
type RoutineColumn = "classId" | "sectionId" | "examTypeId";
/** The columns of exam_routine_paper (what each paper uses). */
type PaperColumn = "timeScheduleId" | "subjectId" | "classRoomId";
export type ExamRoutineColumn = RoutineColumn | PaperColumn;

const ROUTINE_COLUMNS: readonly ExamRoutineColumn[] = [
  "classId",
  "sectionId",
  "examTypeId",
];

function isRoutineColumn(column: ExamRoutineColumn): column is RoutineColumn {
  return ROUTINE_COLUMNS.includes(column);
}

/** The ids that some exam routine (or its papers) uses in `column`. */
export async function usedInExamRoutine(
  column: ExamRoutineColumn,
  ids: number[],
): Promise<number[]> {
  const rows: Record<string, unknown>[] = isRoutineColumn(column)
    ? await prisma.examRoutine.findMany({
        where: { [column]: { in: ids } },
        select: { [column]: true },
        distinct: [column],
      })
    : await prisma.examRoutinePaper.findMany({
        where: { [column]: { in: ids } },
        select: { [column]: true },
        distinct: [column],
      });
  return rows.flatMap((row) => {
    const id = row[column];
    return typeof id === "number" ? [id] : [];
  });
}

/** "This room is used in the exam routine and can't be deleted." */
export function examRoutineInUse(
  column: ExamRoutineColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedInExamRoutine(column, ids),
    one: `This ${noun} is used in the exam routine and can't be deleted.`,
    many: `Some selected ${plural} are used in the exam routine. Nothing was deleted.`,
  };
}

/** Exam Type's own wording (A-18). */
export const EXAM_TYPE_IN_USE: InUse = {
  find: (ids) => usedInExamRoutine("examTypeId", ids),
  one: "This exam type is used by exam routines and can't be deleted.",
  many: "Some selected exam types are used by exam routines. Nothing was deleted.",
};

/**
 * The session's exam papers of a class-section, and its name for messages:
 * Subject Assign may not take away a subject they use (papersLeftBehind).
 */
export async function examPapersOf(
  db: Prisma.TransactionClient,
  sessionId: number,
  pair: { classId: number; sectionId: number },
): Promise<{ papers: AssignedPaper[]; classSection: string }> {
  const rows = await db.examRoutinePaper.findMany({
    where: { sessionId, classId: pair.classId, sectionId: pair.sectionId },
    select: {
      subjectId: true,
      subject: { select: { name: true } },
      examRoutine: {
        select: {
          examType: { select: { name: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
  });
  const [first] = rows;
  return {
    papers: rows.map((row) => ({
      subjectId: row.subjectId,
      subjectName: row.subject.name,
      examTypeName: row.examRoutine.examType.name,
    })),
    classSection: first
      ? classSectionName(
          first.examRoutine.class.name,
          first.examRoutine.section.name,
        )
      : "",
  };
}
