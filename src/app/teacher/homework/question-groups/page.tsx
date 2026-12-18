// A-28 Question Group, teacher area (OQ-11): PRD §4, Question Group 2.png. The
// shared name + status page: "Add Question Group" on the left ("Edit
// Question Group" once a pencil is clicked), the list on the right. ?page=
// and ?perPage= choose the rows. Teachers manage it as admins do (OQ-11).
import type { Metadata } from "next";
import { QuestionGroupsPage } from "@/features/homework/question-groups/components/question-groups-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Question Group" };

export default async function TeacherQuestionGroupsPage({
  searchParams,
}: PageProps<"/teacher/homework/question-groups">) {
  await requireRole("teacher");
  return (
    <QuestionGroupsPage role="teacher" searchParams={await searchParams} />
  );
}
