// BR-G3 for the records a period points at: a class, section, shift, time
// slot, subject or room in the class routine (in any session) can't be
// deleted. The foreign keys (onDelete: Restrict) refuse it too; these checks
// say why first, and deleteRecord asks them again after a P2003.
import "server-only";
import { prisma } from "@/lib/db";
import type { InUse } from "@/lib/crud";

export type RoutineColumn =
  | "classId"
  | "sectionId"
  | "shiftId"
  | "timeScheduleId"
  | "subjectId"
  | "classRoomId";

/** The ids that some period uses in `column`. */
export async function usedInRoutine(
  column: RoutineColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.classRoutine.findMany({
    where: { [column]: { in: ids } },
    select: { [column]: true },
    distinct: [column],
  });
  return rows.flatMap((row) => {
    const id = row[column];
    return typeof id === "number" ? [id] : [];
  });
}

/** "This room is used in the class routine and can't be deleted." */
export function routineInUse(
  column: RoutineColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedInRoutine(column, ids),
    one: `This ${noun} is used in the class routine and can't be deleted.`,
    many: `Some selected ${plural} are used in the class routine. Nothing was deleted.`,
  };
}
