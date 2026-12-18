// A-27 Homework Edit (teacher, no design): the add form, filled in. Once
// students have submitted, its class, subject, type, marks and questions
// stay (OQ-10).
import type { Metadata } from "next";
import { EditHomeworkPage } from "@/features/homework/homework/components/homework-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Homework" };

export default async function TeacherEditHomeworkPage({
  params,
}: PageProps<"/teacher/homework/[id]/edit">) {
  await requireRole("teacher");
  return <EditHomeworkPage role="teacher" id={(await params).id} />;
}
