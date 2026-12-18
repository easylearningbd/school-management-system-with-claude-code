// S-05 Exam Routine: PRD §4.5, Student Dashboard/Exam Routine 2.png. The
// student's own exam routine only: the class and section come from their
// enrollment in the current session, never from the URL (CLAUDE.md §6);
// ?type= is only the exam type, one of the active ones.
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { EXAM_ROUTINE_PATH } from "@/features/routines/entities";
import { StudentExamRoutine } from "@/features/routines/exam-routine/components/student-exam-routine";
import {
  activeExamTypeChoices,
  studentExamSheet,
} from "@/features/routines/exam-routine/queries";
import { EXAM_ROUTINE_MESSAGES as M } from "@/features/routines/exam-routine/rules";
import { getStudentClassSection } from "@/features/students/enrollment";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Exam Routine" };

/** The URL's exam type, when it is one of the choices. */
function chosenType(
  value: string | string[] | undefined,
  choices: readonly { id: number }[],
): number | null {
  const id = parseRecordId(
    Array.isArray(value) ? (value[0] ?? "") : (value ?? ""),
  );
  return choices.some((choice) => choice.id === id) ? id : null;
}

export default async function StudentExamRoutinePage({
  searchParams,
}: PageProps<"/dashboard/exam-routine">) {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const enrolled = session
    ? (await getStudentClassSection(user.id, session.id)) !== null
    : false;
  const header = (
    <PageHeader
      title="Exam Routine"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Exam Routine" },
      ]}
    />
  );
  if (!session || !enrolled) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      </>
    );
  }

  const types = await activeExamTypeChoices();
  const typeId = chosenType((await searchParams).type, types);
  const sheet =
    typeId === null
      ? null
      : await studentExamSheet(user.id, session.id, typeId);

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Filtering" />
          <Form
            action={EXAM_ROUTINE_PATH.student}
            className="flex flex-wrap items-end justify-between gap-4 px-6 pt-5 pb-6"
          >
            <div className="w-full md:max-w-[512px]">
              <FormField id="type" label="Select Exam Type">
                {(field) => (
                  <Select
                    {...field}
                    // A new search mounts it again with the URL's choice.
                    key={typeId ?? "none"}
                    name="type"
                    defaultValue={typeId === null ? "" : String(typeId)}
                  >
                    <option value="">Select Exam Type</option>
                    {types.map((type) => (
                      <option key={type.id} value={String(type.id)}>
                        {type.label}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            </div>
            <Button
              type="submit"
              size="lg"
              icon={<Icon icon={Search} size={16} />}
            >
              Search
            </Button>
          </Form>
        </Card>
        {typeId === null ? null : sheet ? (
          <StudentExamRoutine sheet={sheet} />
        ) : (
          <Card>
            <CardHeader title="Exam Routine" />
            <EmptyState title={M.noRoutineForType} message="" />
          </Card>
        )}
      </div>
    </>
  );
}
