// A-30 Question Edit (admin, no design): the create form, filled in. A
// question used in homework keeps all but its status (OQ-11).
import type { Metadata } from "next";
import { EditQuestionPage } from "@/features/homework/questions/components/question-pages";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Question Edit" };

export default async function AdminEditQuestionPage({
  params,
}: PageProps<"/admin/homework/questions/[id]/edit">) {
  await requireRole("admin");
  return <EditQuestionPage role="admin" id={(await params).id} />;
}
