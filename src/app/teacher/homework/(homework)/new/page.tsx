// A-27 Homework Add (teacher): PRD §4, Admin Dashboard/Homework Add
// Document.png and Homework Add Quiz.png.
import type { Metadata } from "next";
import { NewHomeworkPage } from "@/features/homework/homework/components/homework-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Add Homework" };

export default async function TeacherNewHomeworkPage() {
  await requireRole("teacher");
  return <NewHomeworkPage role="teacher" />;
}
