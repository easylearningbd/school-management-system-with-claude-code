// The Exam Assign pages (A-21 list, A-22 Add and Edit), admin only: the
// route's page checks the role first. Everything is the working session's
// (BR-G4).
import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { examAssignNewPath } from "../../entities";
import {
  createExamAssigns,
  deleteExamAssign,
  getAssignableSubjects,
  updateExamAssignParts,
} from "../actions";
import {
  examAssignFilterOptions,
  examAssignFormOptions,
  getExamAssignForEdit,
  listExamAssigns,
} from "../queries";
import { ExamAssignEditForm } from "./exam-assign-edit-form";
import { ExamAssignForm } from "./exam-assign-form";
import { ExamAssignList } from "./exam-assign-list";
import { ExamAssignLocked } from "./exam-assign-locked";

export async function ExamAssignListPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await getWorkingSession();
  const sessionId = session?.id ?? null;
  const filterOptions = await examAssignFilterOptions(sessionId);
  const list = await listExamAssigns(searchParams, sessionId, filterOptions);
  return (
    <>
      <PageHeader
        title="Exam Assign"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Exam Assign" },
        ]}
        actions={
          <ButtonLink
            href={examAssignNewPath}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Exam Assign
          </ButtonLink>
        }
      />
      <ExamAssignList
        list={list}
        filterOptions={filterOptions}
        remove={deleteExamAssign}
      />
    </>
  );
}

export async function ExamAssignAddPage() {
  const options = await examAssignFormOptions();
  return (
    <ExamAssignForm
      options={options}
      loadSubjects={getAssignableSubjects}
      save={createExamAssigns}
    />
  );
}

/** An id that is not an assign of the working session shows 404. */
export async function ExamAssignEditPage({ id }: { id: string }) {
  const assignId = parseRecordId(id);
  if (assignId === null) notFound();
  const session = await getWorkingSession();
  const assign = await getExamAssignForEdit(assignId, session?.id ?? null);
  if (!assign) notFound();
  if (assign.locked) return <ExamAssignLocked assign={assign} />;
  return (
    <ExamAssignEditForm
      assign={assign}
      save={updateExamAssignParts.bind(null, assign.id)}
    />
  );
}
