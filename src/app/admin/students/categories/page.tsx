// A-33 Student Category ("Category List"): PRD §4.3, Student Category 2.png.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import {
  createStudentCategory,
  deleteStudentCategory,
  updateStudentCategory,
} from "@/features/students/categories/actions";
import { listStudentCategories } from "@/features/students/categories/queries";
import { STUDENT_CATEGORY_NOUNS } from "@/features/students/entities";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Student Category" };

export default async function StudentCategoriesPage({
  searchParams,
}: PageProps<"/admin/students/categories">) {
  await requireRole("admin");
  const list = await listStudentCategories(await searchParams);
  return (
    <NameStatusPage
      nouns={STUDENT_CATEGORY_NOUNS}
      title="Category List"
      serialLabel="SL"
      nameWidth="w-[56%]"
      list={list}
      actions={{
        create: createStudentCategory,
        update: updateStudentCategory,
        remove: deleteStudentCategory,
      }}
    />
  );
}
