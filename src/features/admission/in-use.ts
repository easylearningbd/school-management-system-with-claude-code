// BR-G3 for the records an online application points at: a class, section
// or shift that any application (of any session or status) uses can't be
// deleted. The foreign keys (onDelete: Restrict) refuse it too; this check
// says why first, and deleteRecord asks it again after a P2003. Deleting
// the applications (A-35) frees them.
import "server-only";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";

type ApplicationColumn = "classId" | "sectionId" | "shiftId";

/** The ids that some application uses in `column`. */
async function usedByApplications(
  column: ApplicationColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.onlineAdmission.findMany({
    where: { [column]: { in: ids } },
    select: { [column]: true },
    distinct: [column],
  });
  return rows.flatMap((row) => {
    const id = row[column];
    return typeof id === "number" ? [id] : [];
  });
}

/** "This class has online applications and can't be deleted." */
export function admissionInUse(
  column: ApplicationColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedByApplications(column, ids),
    one: `This ${noun} has online applications and can't be deleted.`,
    many: `Some selected ${plural} have online applications. Nothing was deleted.`,
  };
}
