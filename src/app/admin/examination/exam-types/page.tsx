// A-18 Exam Type: PRD §4, Admin Dashboard/Exam Type 2.png.
// The shared name + status page, with an "SL" column and no row checkboxes
// or bulk delete: "Add Exam Type" on the left ("Edit Exam Type" once a
// pencil is clicked), the "Exam Type" list on the right. ?page= and
// ?perPage= choose the rows.
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import { EXAM_TYPE_NOUNS } from "@/features/examination/entities";
import {
  createExamType,
  deleteExamType,
  updateExamType,
} from "@/features/examination/exam-types/actions";
import { listExamTypes } from "@/features/examination/exam-types/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Exam Type" };

export default async function ExamTypesPage({
  searchParams,
}: PageProps<"/admin/examination/exam-types">) {
  await requireRole("admin");
  const list = await listExamTypes(await searchParams);
  return (
    <NameStatusPage
      nouns={EXAM_TYPE_NOUNS}
      serialLabel="SL"
      nameWidth="w-[46%]"
      list={list}
      actions={{
        create: createExamType,
        update: updateExamType,
        remove: deleteExamType,
      }}
    />
  );
}
