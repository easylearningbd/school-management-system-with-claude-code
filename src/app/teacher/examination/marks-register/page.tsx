// T-08 Marks Register list: PRD §4, Marks Register 2.png. The working
// session's registers, newest first (BR-G4), with the Class, Section, Exam
// Type, Subject and keyword filters in the URL. Same rights for admins and
// teachers (OQ-3).
import type { Metadata } from "next";
import { MarksRegisterListPage } from "@/features/examination/marks-register/components/marks-register-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Marks Register" };

export default async function TeacherMarksRegisterPage({
  searchParams,
}: PageProps<"/teacher/examination/marks-register">) {
  await requireRole("teacher");
  return (
    <MarksRegisterListPage role="teacher" searchParams={await searchParams} />
  );
}
