// A-16 Exam Routine list: PRD §4.3, docs/reference/screenshots/Exam
// Routine.png. The working session's routines, newest date first (BR-G4);
// ?page= and ?perPage= choose the rows. Same rights for admins and teachers
// (OQ-3).
import type { Metadata } from "next";
import { ExamRoutineListPage } from "@/features/routines/exam-routine/components/exam-routine-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Routine" };

export default async function AdminExamRoutinePage({
  searchParams,
}: PageProps<"/admin/routines/exam-routine">) {
  await requireRole("admin");
  return <ExamRoutineListPage role="admin" searchParams={await searchParams} />;
}
