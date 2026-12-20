// The student_category table, tied to its page and its nouns. The Prisma
// delegate fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import { feesAssignInUse } from "@/features/fees/assign/in-use";
import {
  STUDENT_CATEGORY_NOUNS,
  STUDENTS_PATH,
} from "@/features/students/entities";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

// BR-G3: a category that students have, or that a fees assign filters its
// students by, can't be deleted. The foreign keys
// (student.student_category_id, fees_assign.student_category_id, onDelete:
// Restrict) refuse it too; these checks say why first, students first.
export const STUDENT_CATEGORIES: NameStatusResource = {
  table: prisma.studentCategory,
  nouns: STUDENT_CATEGORY_NOUNS,
  path: STUDENTS_PATH.categories,
  inUse: [
    {
      find: async (ids) => {
        const used = await prisma.student.findMany({
          where: { studentCategoryId: { in: ids } },
          select: { studentCategoryId: true },
          distinct: ["studentCategoryId"],
        });
        return used.flatMap((row) =>
          row.studentCategoryId === null ? [] : [row.studentCategoryId],
        );
      },
      one: "This student category is used by students and can't be deleted.",
      many: "Some selected student categories are used by students. Nothing was deleted.",
    },
    feesAssignInUse(
      "studentCategoryId",
      "student category",
      "student categories",
    ),
  ],
};
