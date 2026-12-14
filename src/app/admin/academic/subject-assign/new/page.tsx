// A-10 Subject Assign add: PRD §4.3, docs/reference/screenshots/Subject
// Assign Add.png. Saved in the working session (BR-G4).
import type { Metadata } from "next";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { createSubjectAssign } from "@/features/academic/subject-assign/actions";
import { SubjectAssignForm } from "@/features/academic/subject-assign/components/subject-assign-form";
import { subjectAssignOptions } from "@/features/academic/subject-assign/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Subject Assign" };

export default async function NewSubjectAssignPage() {
  await requireRole("admin");
  const [classes, options] = await Promise.all([
    classSectionChoices(),
    subjectAssignOptions(null),
  ]);
  return (
    <SubjectAssignForm
      classes={classes}
      options={options}
      assign={null}
      save={createSubjectAssign}
    />
  );
}
