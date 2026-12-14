// A-08 Edit Subject (no design): the create form at /[id]/edit, filled in.
// An id that is not a subject shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateSubject } from "@/features/academic/subjects/actions";
import { SubjectForm } from "@/features/academic/subjects/components/subject-form";
import { getSubject } from "@/features/academic/subjects/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";

export const metadata: Metadata = { title: "Edit Subject" };

export default async function EditSubjectPage({
  params,
}: PageProps<"/admin/academic/subjects/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const subject = await getSubject(id);
  if (!subject) notFound();
  return (
    <SubjectForm
      subject={subject}
      save={updateSubject.bind(null, subject.id)}
    />
  );
}
