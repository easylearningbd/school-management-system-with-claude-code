// A-10 Edit Subject Assign (no design): the add form at /[id]/edit, filled
// in. An id that is not an assign of the working session shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { updateSubjectAssign } from "@/features/academic/subject-assign/actions";
import { SubjectAssignForm } from "@/features/academic/subject-assign/components/subject-assign-form";
import {
  getSubjectAssign,
  subjectAssignOptions,
} from "@/features/academic/subject-assign/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Edit Subject Assign" };

export default async function EditSubjectAssignPage({
  params,
}: PageProps<"/admin/academic/subject-assign/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  if (!session) notFound();
  const assign = await getSubjectAssign(id, session.id);
  if (!assign) notFound();
  const [classes, options] = await Promise.all([
    classSectionChoices({
      classId: assign.classId,
      sectionId: assign.sectionId,
    }),
    subjectAssignOptions(assign),
  ]);
  return (
    <SubjectAssignForm
      classes={classes}
      options={options}
      assign={assign}
      save={updateSubjectAssign.bind(null, assign.id)}
    />
  );
}
