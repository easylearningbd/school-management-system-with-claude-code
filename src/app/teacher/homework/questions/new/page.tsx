// A-30 Question Create (teacher): PRD §4, Admin Dashboard/Question Create 2.png,
// Question Create Type.png, Question Create Answer.png.
import type { Metadata } from "next";
import { NewQuestionPage } from "@/features/homework/questions/components/question-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Question Create" };

export default async function TeacherNewQuestionPage() {
  await requireRole("teacher");
  return <NewQuestionPage role="teacher" />;
}
