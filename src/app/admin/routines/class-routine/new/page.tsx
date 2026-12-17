// A-15 Class Routine add: PRD §4.3, docs/reference/screenshots/Class
// Routine add.png. One day's periods of a class-section, in the working
// session (BR-G4).
import type { Metadata } from "next";
import { ClassRoutineAddPage } from "@/features/routines/class-routine/components/class-routine-add-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Routine" };

export default async function AdminClassRoutineAddPage({
  searchParams,
}: PageProps<"/admin/routines/class-routine/new">) {
  await requireRole("admin");
  return <ClassRoutineAddPage role="admin" searchParams={await searchParams} />;
}
