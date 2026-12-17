// T-06 Exam Routine list: PRD §4.4, docs/reference/screenshots/Exam
// Routine.png. The working session's routines, newest date first (BR-G4);
// ?page= and ?perPage= choose the rows. Same rights for admins and teachers
// (OQ-3).
import type { Metadata } from "next";
import { ExamRoutineListPage } from "@/features/routines/exam-routine/components/exam-routine-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Routine" };

export default async function TeacherExamRoutinePage({
  searchParams,
}: PageProps<"/teacher/routines/exam-routine">) {
  await requireRole("teacher");
  return (
    <ExamRoutineListPage role="teacher" searchParams={await searchParams} />
  );
}
