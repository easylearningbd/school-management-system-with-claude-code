// T-07 Exam Routine edit (no design): the add form at /[id]/edit, filled
// in; saving replaces the date's papers. An id that is not a routine of the
// working session shows 404.
import type { Metadata } from "next";
import { ExamRoutineFormPage } from "@/features/routines/exam-routine/components/exam-routine-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Exam Routine" };

export default async function TeacherExamRoutineEditPage({
  params,
}: PageProps<"/teacher/routines/exam-routine/[id]/edit">) {
  await requireRole("teacher");
  return <ExamRoutineFormPage role="teacher" id={(await params).id} />;
}
