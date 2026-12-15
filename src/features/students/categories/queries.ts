// Reads for A-33 Student Category and the forms that pick a category.
// Callers check the role first.
import "server-only";
import { prisma } from "@/lib/db";
import { listNameStatus, type NameStatusList } from "@/lib/name-status-crud";
import type { SearchParams } from "@/lib/pagination";
import { STUDENT_CATEGORIES } from "./resource";

export function listStudentCategories(
  params: SearchParams,
): Promise<NameStatusList> {
  return listNameStatus(STUDENT_CATEGORIES, params);
}

export type StudentCategoryChoice = { id: number; name: string };

/**
 * The Category dropdown of Student Create (A-32): the active categories only
 * (BR-G2), in the Category List's order. Student Edit will also have to keep
 * the student's own category when it has become inactive.
 */
export function listActiveStudentCategories(): Promise<
  StudentCategoryChoice[]
> {
  return prisma.studentCategory.findMany({
    where: { status: "ACTIVE" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
}
