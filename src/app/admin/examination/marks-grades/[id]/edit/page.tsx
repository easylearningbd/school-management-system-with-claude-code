// A-20 Marks Grade edit (no design): the add form at /[id]/edit, filled in
// (Marks Grade Add 2.png). An id that is not a grade shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateMarksGrade } from "@/features/examination/marks-grades/actions";
import { MarksGradeForm } from "@/features/examination/marks-grades/components/marks-grade-form";
import { getMarksGrade } from "@/features/examination/marks-grades/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";

export const metadata: Metadata = { title: "Edit Marks Grade" };

export default async function EditMarksGradePage({
  params,
}: PageProps<"/admin/examination/marks-grades/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const grade = await getMarksGrade(id);
  if (!grade) notFound();
  return (
    <MarksGradeForm
      grade={grade}
      save={updateMarksGrade.bind(null, grade.id)}
    />
  );
}
