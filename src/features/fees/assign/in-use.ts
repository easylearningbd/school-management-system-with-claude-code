// BR-G3 for the records a fees assign points at: a class, section, student
// category or fees group that a fees assign (of any session) uses can't be
// deleted, nor a fees master that students have fees of. The foreign keys
// (onDelete: Restrict) refuse it too; these checks say why first, and
// deleteRecord asks them again after a P2003. Deleting the assign (Fees
// Assign list) frees them.
import "server-only";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";

type AssignColumn =
  "classId" | "sectionId" | "studentCategoryId" | "feesGroupId";

/** The ids that some fees assign uses in `column`. */
async function usedByAssigns(
  column: AssignColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.feesAssign.findMany({
    where: { [column]: { in: ids } },
    select: { [column]: true },
    distinct: [column],
  });
  return rows.flatMap((row) => {
    const id = row[column];
    return typeof id === "number" ? [id] : [];
  });
}

/** "This class has fees assigned and can't be deleted." */
export function feesAssignInUse(
  column: AssignColumn,
  noun: string,
  plural: string,
): InUse {
  return {
    find: (ids) => usedByAssigns(column, ids),
    one: `This ${noun} has fees assigned and can't be deleted.`,
    many: `Some selected ${plural} have fees assigned. Nothing was deleted.`,
  };
}

/** The fees masters among `ids` that students have fees of. */
export async function feesMastersWithStudentFees(
  ids: number[],
): Promise<number[]> {
  const used = await prisma.studentFee.findMany({
    where: { feesMasterId: { in: ids } },
    select: { feesMasterId: true },
    distinct: ["feesMasterId"],
  });
  return used.map((row) => row.feesMasterId);
}
