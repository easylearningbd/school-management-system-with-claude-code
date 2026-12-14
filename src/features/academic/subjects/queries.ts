// Reads for the Subject pages (A-07, A-08). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { ACADEMIC_PATH } from "../entities";
import type { SubjectRecord, SubjectRow } from "./schemas";

/** One page of subjects, newest first. */
export function listSubjects(
  searchParams: SearchParams,
): Promise<ListPage<SubjectRow>> {
  return listPage(
    ACADEMIC_PATH.subjects,
    searchParams,
    () => prisma.subject.count(),
    ({ skip, take }) =>
      prisma.subject.findMany({
        orderBy: { id: "desc" },
        skip,
        take,
        select: { id: true, name: true, code: true, type: true, status: true },
      }),
  );
}

/** The subject an edit page opens, or null when there is none with this id. */
export function getSubject(id: number): Promise<SubjectRecord | null> {
  return prisma.subject.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      code: true,
      category: true,
      type: true,
      status: true,
    },
  });
}
