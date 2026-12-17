// A-22 Exam Assign add: PRD §4.3, Exam Assign Add 2.png (given with the
// task; the repo has docs/reference/screenshots/Exam Assign Add.png). One
// assign per exam type x section x subject, in the working session (BR-E2,
// OQ-15).
import type { Metadata } from "next";
import { ExamAssignAddPage } from "@/features/examination/exam-assign/components/exam-assign-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Assign" };

export default async function AdminExamAssignAddPage() {
  await requireRole("admin");
  return <ExamAssignAddPage />;
}
