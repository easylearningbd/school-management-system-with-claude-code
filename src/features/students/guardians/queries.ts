// Reads for the guardian pages: the admin's A-53 Parent List and A-54 edit
// page, and the teacher's T-17 Parent List (all guardians until OQ-2).
// Callers check the role first.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { parseGuardianSearch, type GuardianSearch } from "./rules";
import type { GuardianRecord, GuardianRow } from "./schemas";

function searchWhere(search: GuardianSearch | null): Prisma.GuardianWhereInput {
  if (!search) return {};
  // The columns' collation (utf8mb4_unicode_ci) ignores case.
  const or: Prisma.GuardianWhereInput[] = [
    { name: { contains: search.text } },
    { email: { contains: search.text } },
  ];
  if (search.digits) or.push({ phoneDigits: { contains: search.digits } });
  return { OR: or };
}

/**
 * One page of guardians, newest first, matching ?q= if given. `path` is the
 * list page asking (admin or teacher), for the past-the-end redirect;
 * `scope` the guardians the user may see (teacherGuardianScope), all if
 * left out.
 */
export function listGuardians(
  path: string,
  searchParams: SearchParams,
  scope: Prisma.GuardianWhereInput = {},
): Promise<ListPage<GuardianRow>> {
  const where: Prisma.GuardianWhereInput = {
    AND: [scope, searchWhere(parseGuardianSearch(searchParams.q))],
  };
  return listPage(
    path,
    searchParams,
    () => prisma.guardian.count({ where }),
    async ({ skip, take }) => {
      const guardians = await prisma.guardian.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          placeOfWork: true,
          position: true,
          address: true,
          status: true,
          imageFileId: true,
        },
      });
      // No student points at a guardian yet (student.guardian_id, BR-P3):
      // the Students module selects them here and the Childs column lists
      // them.
      return guardians.map((guardian) => ({ ...guardian, children: [] }));
    },
  );
}

/** The guardian an edit page opens, or null when there is none with this id. */
export function getGuardian(id: number): Promise<GuardianRecord | null> {
  return prisma.guardian.findUnique({
    where: { id },
    select: {
      id: true,
      fatherName: true,
      fatherPhone: true,
      fatherProfession: true,
      fatherImageFileId: true,
      motherName: true,
      motherPhone: true,
      motherProfession: true,
      motherImageFileId: true,
      fatherNationality: true,
      fatherIdNumber: true,
      motherIdNumber: true,
      status: true,
      name: true,
      phone: true,
      profession: true,
      imageFileId: true,
      email: true,
      address: true,
      relation: true,
      position: true,
      placeOfWork: true,
    },
  });
}
