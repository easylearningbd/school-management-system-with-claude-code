// T-05 Class Routine add: PRD §4.4, Teacher Dashboard/Class Routine add.png
// (the same as A-15). Teachers have the admin's rights here (OQ-3).
import type { Metadata } from "next";
import { ClassRoutineAddPage } from "@/features/routines/class-routine/components/class-routine-add-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Routine" };

export default async function TeacherClassRoutineAddPage({
  searchParams,
}: PageProps<"/teacher/routines/class-routine/new">) {
  await requireRole("teacher");
  return (
    <ClassRoutineAddPage role="teacher" searchParams={await searchParams} />
  );
}
