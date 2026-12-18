// A-26 Homework list (teacher): PRD §4, Admin Dashboard/Homework 2.png. The
// same page as the other editor's (OQ-10); ?class=, ?section=, ?subject=,
// ?q=, ?page=, ?perPage=.
import type { Metadata } from "next";
import { HomeworkListPage } from "@/features/homework/homework/components/homework-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Homework" };

export default async function TeacherHomeworkPage({
  searchParams,
}: PageProps<"/teacher/homework">) {
  await requireRole("teacher");
  return <HomeworkListPage role="teacher" searchParams={await searchParams} />;
}
