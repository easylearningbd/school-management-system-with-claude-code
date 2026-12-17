// T-04 Class Routine (weekly timetable): PRD §4.4, Teacher
// Dashboard/Class Routine.png. Teachers add, edit, delete and move periods
// as admins do (OQ-3), on every class for now (OQ-2).
import type { Metadata } from "next";
import { ClassRoutinePage } from "@/features/routines/class-routine/components/class-routine-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Routine" };

export default async function TeacherClassRoutinePage({
  searchParams,
}: PageProps<"/teacher/routines/class-routine">) {
  await requireRole("teacher");
  return <ClassRoutinePage role="teacher" searchParams={await searchParams} />;
}
