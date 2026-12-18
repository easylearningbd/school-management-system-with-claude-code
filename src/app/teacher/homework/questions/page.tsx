// A-29 Question List (teacher): PRD §4, Admin Dashboard/Question List 2.png.
// The same page as the other editor's (OQ-11); ?q=, ?page=, ?perPage=.
import type { Metadata } from "next";
import { QuestionListPage } from "@/features/homework/questions/components/question-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Question List" };

export default async function TeacherQuestionsPage({
  searchParams,
}: PageProps<"/teacher/homework/questions">) {
  await requireRole("teacher");
  return <QuestionListPage role="teacher" searchParams={await searchParams} />;
}
