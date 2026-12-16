// The designation table, tied to its page and its nouns. The Prisma delegate
// fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import { DESIGNATION_NOUNS, STAFF_PATH } from "@/features/staff/entities";
import type { InUse } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

export const DESIGNATION_IN_USE_MESSAGE =
  "This designation is assigned to staff and can't be deleted.";

// BR-G3: a designation that staff have can't be deleted. This check says why
// first; the foreign key (staff.designation_id, onDelete: Restrict) refuses
// it too, and the delete then gives the same message (P2003).
const DESIGNATION_IN_USE: InUse = {
  find: async (ids) => {
    const used = await prisma.staff.findMany({
      where: { designationId: { in: ids } },
      select: { designationId: true },
      distinct: ["designationId"],
    });
    return used.map((row) => row.designationId);
  },
  one: DESIGNATION_IN_USE_MESSAGE,
  many: DESIGNATION_IN_USE_MESSAGE,
};

export const DESIGNATIONS: NameStatusResource = {
  table: prisma.designation,
  nouns: DESIGNATION_NOUNS,
  path: STAFF_PATH.designations,
  inUse: DESIGNATION_IN_USE,
};
