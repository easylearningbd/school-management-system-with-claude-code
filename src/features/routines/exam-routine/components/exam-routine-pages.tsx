// The Exam Routine pages, shared by A-16/A-17 (admin) and T-06/T-07
// (teacher): the same list, form and rights (OQ-3). The page that renders
// one checks the role first. Everything is the working session's (BR-G4).
import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { examRoutineNewPath, type RoutineEditorRole } from "../../entities";
import { createExamRoutine, updateExamRoutine } from "../actions";
import {
  examRoutineFormOptions,
  getExamRoutineForEdit,
  listExamRoutines,
} from "../queries";
import { ExamRoutineForm } from "./exam-routine-form";
import { ExamRoutineList } from "./exam-routine-list";

export async function ExamRoutineListPage({
  role,
  searchParams,
}: {
  role: RoutineEditorRole;
  searchParams: SearchParams;
}) {
  const session = await getWorkingSession();
  const list = await listExamRoutines(role, session?.id ?? null, searchParams);
  return (
    <>
      <PageHeader
        title="Exam Routine"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Exam Routine" },
        ]}
        actions={
          <ButtonLink
            href={examRoutineNewPath(role)}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <ExamRoutineList role={role} list={list} />
    </>
  );
}

/**
 * The Add page (`id` null) or the Edit page of routine `id`: an id that is
 * not a routine of the working session shows 404.
 */
export async function ExamRoutineFormPage({
  role,
  id,
}: {
  role: RoutineEditorRole;
  id: string | null;
}) {
  const session = await getWorkingSession();
  let routine = null;
  if (id !== null) {
    const routineId = parseRecordId(id);
    if (routineId === null || !session) notFound();
    routine = await getExamRoutineForEdit(role, session.id, routineId);
    if (!routine) notFound();
  }
  const options = await examRoutineFormOptions(session?.id ?? null, routine);
  return (
    <ExamRoutineForm
      role={role}
      options={options}
      routine={routine}
      save={
        routine ? updateExamRoutine.bind(null, routine.id) : createExamRoutine
      }
    />
  );
}
