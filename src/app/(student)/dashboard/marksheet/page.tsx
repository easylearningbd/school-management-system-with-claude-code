// S-09 Marksheet: PRD §4.5, Marksheet.png. The student's own marksheet only:
// the class, section and roll come from their enrollment in the current
// session, never from the URL (CLAUDE.md §6); ?type= is only the exam type,
// one of the active ones. Shown once every subject of that exam has the
// student's marks (BR-E5); computed on every load (BR-E4).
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
import { MARKSHEET_PATH } from "@/features/examination/entities";
import { StudentMarksheet } from "@/features/examination/results/components/student-marksheet";
import { loadStudentMarksheet } from "@/features/examination/results/queries";
import { RESULT_MESSAGES as R } from "@/features/examination/results/rules";
import { EXAM_ROUTINE_MESSAGES } from "@/features/routines/exam-routine/rules";
import { todayAtSchool } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Marksheet" };

export default async function StudentMarksheetPage({
  searchParams,
}: PageProps<"/dashboard/marksheet">) {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const page = session
    ? await loadStudentMarksheet(user.id, session.id, await searchParams)
    : ({ enrolled: false } as const);
  const header = (
    <PageHeader
      title="Marksheet"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Marksheet" },
      ]}
    />
  );
  if (!page.enrolled) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={EXAM_ROUTINE_MESSAGES.notEnrolled} message="" />
        </Card>
      </>
    );
  }

  const { examTypes, typeId, marksheet } = page;
  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Filtering" />
          <Form
            action={MARKSHEET_PATH.student}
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
                    {examTypes.map((type) => (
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
        {marksheet === null ? null : marksheet.sheet.status === "complete" ? (
          <StudentMarksheet
            marksheet={marksheet}
            year={Number(todayAtSchool().slice(0, 4))}
          />
        ) : (
          <Card>
            <CardHeader title="Marksheet" />
            <EmptyState title={R.notPublished} message={R.notPublishedDetail} />
          </Card>
        )}
      </div>
    </>
  );
}
