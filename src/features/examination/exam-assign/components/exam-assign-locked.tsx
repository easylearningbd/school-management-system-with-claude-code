import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { FormField } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { EXAMINATION_PATH } from "../../entities";
import type { ExamAssignForEdit } from "../queries";
import { EXAM_ASSIGN_MESSAGES as M, markLabel, totalOf } from "../rules";

// A-22 Exam Assign edit of an assign that has marks (A-24): its mark
// distribution can't change any more (the marks point at its rows), so the
// page shows it read-only under a note, with Cancel back to the list.

const LIST = EXAMINATION_PATH.examAssign;

export function ExamAssignLocked({ assign }: { assign: ExamAssignForEdit }) {
  const fixed: [string, string, string][] = [
    ["examType", "Exam Type", assign.examTypeName],
    ["class", "Class", assign.className],
    ["section", "Section", assign.sectionName],
    ["subject", "Subjects", assign.subjectName],
  ];
  const total = markLabel(totalOf(assign.parts.map((part) => part.mark)));
  return (
    <>
      <PageHeader
        title="Exam Assign"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Exam Assign", href: LIST },
          { label: "Edit" },
        ]}
      />
      <Card>
        <CardHeader title="Exam Assign" />
        <div className="flex flex-col gap-6 p-6">
          <Alert tone="warning" title={M.marksLocked} />
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            {fixed.map(([id, label, value]) => (
              <FormField key={id} id={id} label={label} required>
                {(field) => (
                  <TextInput {...field} value={value} readOnly disabled />
                )}
              </FormField>
            ))}
          </div>
          <div className="grid items-start gap-6 md:grid-cols-2">
            <section
              aria-labelledby="locked-subject"
              className="flex min-w-0 flex-col rounded-xl border border-border bg-card"
            >
              <header className="border-b border-border px-4 py-3">
                <h3
                  id="locked-subject"
                  className="text-base font-semibold text-heading"
                >
                  {assign.subjectName}
                </h3>
              </header>
              <dl className="flex flex-col gap-3 p-4 text-sm">
                {assign.parts.map((part) => (
                  <div
                    key={part.title}
                    className="flex justify-between gap-6 rounded-lg border border-border px-3 py-2"
                  >
                    <dt className="wrap-anywhere">{part.title}</dt>
                    <dd className="font-semibold whitespace-nowrap tabular-nums">
                      {markLabel(part.mark)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between gap-6 px-3 pt-1 font-semibold text-heading">
                  <dt>Total Mark</dt>
                  <dd className="tabular-nums">{total}</dd>
                </div>
              </dl>
            </section>
          </div>
          <div className="flex justify-end pt-4">
            <ButtonLink href={LIST} variant="outline" size="lg">
              Cancel
            </ButtonLink>
          </div>
        </div>
      </Card>
    </>
  );
}
