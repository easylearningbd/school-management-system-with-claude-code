// T-07 Exam Routine add: PRD §4.4, docs/reference/screenshots/Exam
// Routine Add.png. One exam date of a class-section with its papers, in the
// working session (BR-G4, BR-R4).
import type { Metadata } from "next";
import { ExamRoutineFormPage } from "@/features/routines/exam-routine/components/exam-routine-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Routine" };

export default async function TeacherExamRoutineAddPage() {
  await requireRole("teacher");
  return <ExamRoutineFormPage role="teacher" id={null} />;
}
