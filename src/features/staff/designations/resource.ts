// The designation table, tied to its page and its nouns. The Prisma delegate
// fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import { DESIGNATION_NOUNS, STAFF_PATH } from "@/features/staff/entities";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

// Nothing points at a designation yet, so any designation can be deleted.
// When the Staff module adds staff.designation_id (nullable, onDelete:
// Restrict), add `inUse` here so the page says why first (BR-G3), as Student
// Category does:
//   one: "This designation is assigned to staff and can't be deleted."
export const DESIGNATIONS: NameStatusResource = {
  table: prisma.designation,
  nouns: DESIGNATION_NOUNS,
  path: STAFF_PATH.designations,
};
