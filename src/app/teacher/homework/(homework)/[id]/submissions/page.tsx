// Homework Submissions (teacher, no design): every student who gets the
// homework, their submission and its marks (OQ-10: teachers mark).
import type { Metadata } from "next";
import { SubmissionsPage } from "@/features/homework/submissions/components/submissions-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Submissions" };

export default async function TeacherHomeworkSubmissionsPage({
  params,
}: PageProps<"/teacher/homework/[id]/submissions">) {
  await requireRole("teacher");
  return <SubmissionsPage role="teacher" id={(await params).id} />;
}
