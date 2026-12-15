// The student_category table, tied to its page and its nouns. The Prisma
// delegate fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import {
  STUDENT_CATEGORY_NOUNS,
  STUDENTS_PATH,
} from "@/features/students/entities";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

// No inUse check yet: nothing points at student_category. It comes with the
// student table (see deleteStudentCategory).
export const STUDENT_CATEGORIES: NameStatusResource = {
  table: prisma.studentCategory,
  nouns: STUDENT_CATEGORY_NOUNS,
  path: STUDENTS_PATH.categories,
};
