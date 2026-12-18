// Homework Submissions (admin, no design): every student who gets the
// homework, their submission and its marks (OQ-10: teachers mark).
import type { Metadata } from "next";
import { SubmissionsPage } from "@/features/homework/submissions/components/submissions-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Submissions" };

export default async function AdminHomeworkSubmissionsPage({
  params,
}: PageProps<"/admin/homework/[id]/submissions">) {
  await requireRole("admin");
  return <SubmissionsPage role="admin" id={(await params).id} />;
}
