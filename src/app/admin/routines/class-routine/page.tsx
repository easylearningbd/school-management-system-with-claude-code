// A-14 Class Routine (timetable): PRD §4.3. The teacher's T-04 calendar
// with full admin rights (OQ-19); there is no admin design.
import type { Metadata } from "next";
import { ClassRoutinePage } from "@/features/routines/class-routine/components/class-routine-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Routine" };

export default async function AdminClassRoutinePage({
  searchParams,
}: PageProps<"/admin/routines/class-routine">) {
  await requireRole("admin");
  return <ClassRoutinePage role="admin" searchParams={await searchParams} />;
}
