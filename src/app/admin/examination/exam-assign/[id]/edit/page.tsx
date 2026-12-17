// A-22 Exam Assign edit (no design): the add form at /[id]/edit for one
// assign, its choices read-only; saving replaces its mark rows and total.
// An id that is not an assign of the working session shows 404.
import type { Metadata } from "next";
import { ExamAssignEditPage } from "@/features/examination/exam-assign/components/exam-assign-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Exam Assign" };

export default async function AdminExamAssignEditPage({
  params,
}: PageProps<"/admin/examination/exam-assign/[id]/edit">) {
  await requireRole("admin");
  return <ExamAssignEditPage id={(await params).id} />;
}
