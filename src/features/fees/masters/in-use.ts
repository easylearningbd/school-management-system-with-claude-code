// BR-G3 for the pages before Fees Master: a fees group or fees type that a
// fees master of any session uses can't be deleted. The foreign keys
// (onDelete: Restrict) refuse it too; these checks say why first.
import "server-only";
import { prisma } from "@/lib/db";

/** The fees groups among `ids` that a fees master uses. */
export async function feesGroupsWithMasters(ids: number[]): Promise<number[]> {
  const used = await prisma.feesMaster.findMany({
    where: { feesGroupId: { in: ids } },
    select: { feesGroupId: true },
    distinct: ["feesGroupId"],
  });
  return used.map((row) => row.feesGroupId);
}

/** The fees types among `ids` that a fees master uses. */
export async function feesTypesWithMasters(ids: number[]): Promise<number[]> {
  const used = await prisma.feesMaster.findMany({
    where: { feesTypeId: { in: ids } },
    select: { feesTypeId: true },
    distinct: ["feesTypeId"],
  });
  return used.map((row) => row.feesTypeId);
}
