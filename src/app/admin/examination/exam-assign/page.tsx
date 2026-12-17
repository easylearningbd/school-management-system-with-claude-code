// A-21 Exam Assign list: PRD §4.3, Exam Assign 2.png (given with the task;
// the repo has docs/reference/screenshots/Exam Assign.png). The working
// session's assigns, newest first (BR-G4); ?class=, ?section=, ?type=,
// ?subject= and ?q= filter them, ?page= and ?perPage= choose the rows.
import type { Metadata } from "next";
import { ExamAssignListPage } from "@/features/examination/exam-assign/components/exam-assign-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Assign" };

export default async function AdminExamAssignPage({
  searchParams,
}: PageProps<"/admin/examination/exam-assign">) {
  await requireRole("admin");
  return <ExamAssignListPage searchParams={await searchParams} />;
}
