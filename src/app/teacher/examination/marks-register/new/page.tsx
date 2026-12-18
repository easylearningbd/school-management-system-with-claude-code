// T-09 Marks Register add: PRD §4, Marks Register Add 2.png. Class, Section,
// Exam Type and Subject, then one row per student of the class-section.
import type { Metadata } from "next";
import { MarksRegisterAddPage } from "@/features/examination/marks-register/components/marks-register-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Add Marks Register" };

export default async function TeacherMarksRegisterNewPage() {
  await requireRole("teacher");
  return <MarksRegisterAddPage role="teacher" />;
}
