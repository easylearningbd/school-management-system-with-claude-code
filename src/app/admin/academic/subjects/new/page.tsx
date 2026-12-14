// A-08 Create Subject: PRD §4.3, docs/reference/screenshots/Subject Add.png.
import type { Metadata } from "next";
import { createSubject } from "@/features/academic/subjects/actions";
import { SubjectForm } from "@/features/academic/subjects/components/subject-form";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Create Subject" };

export default async function NewSubjectPage() {
  await requireRole("admin");
  return <SubjectForm subject={null} save={createSubject} />;
}
