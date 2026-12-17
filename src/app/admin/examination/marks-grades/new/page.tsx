// A-20 Marks Grade add: PRD §4, Admin Dashboard/Marks Grade Add 2.png.
import type { Metadata } from "next";
import { createMarksGrade } from "@/features/examination/marks-grades/actions";
import { MarksGradeForm } from "@/features/examination/marks-grades/components/marks-grade-form";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Add Marks Grade" };

export default async function NewMarksGradePage() {
  await requireRole("admin");
  return <MarksGradeForm grade={null} save={createMarksGrade} />;
}
