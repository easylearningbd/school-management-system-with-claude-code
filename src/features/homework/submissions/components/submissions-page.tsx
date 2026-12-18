// A homework's Submissions page (our design system; no screenshot), one
// page for admins and teachers (OQ-10: teachers mark; OQ-2/OQ-3): the
// homework's summary, then every student who gets it with their
// submission and marks. Each route checks its own role and renders this.
// An id that is not a homework of the working session shows 404.
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { HomeworkTypeBadge } from "../../components/homework-cells";
import { HomeworkSummary } from "../../components/homework-summary";
import { HOMEWORK_PATH, type HomeworkEditorRole } from "../../entities";
import {
  loadSubmissionAnswers,
  saveAnswerMarks,
  saveDocumentMarks,
} from "../actions";
import { getSubmissionsView } from "../queries";
import { SUBMISSION_MESSAGES as M } from "../rules";
import type { SubmissionsView } from "../schemas";
import { SubmissionsTable } from "./submissions-table";

/**
 * What the table's forms were filled from: a save (here or elsewhere)
 * changes it, and the refreshed page then starts them afresh.
 */
function versionOf(view: SubmissionsView): string {
  return view.rows
    .map((row) =>
      row.submission ? `${row.submission.id}@${row.submission.updatedAt}` : "",
    )
    .join(",");
}

export async function SubmissionsPage({
  role,
  id: rawId,
}: {
  role: HomeworkEditorRole;
  id: string;
}) {
  const id = parseRecordId(rawId);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const view = await getSubmissionsView(role, id, session?.id ?? null);
  if (!view) notFound();
  return (
    <>
      <PageHeader
        title="Submissions"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Homework", href: HOMEWORK_PATH[role] },
          { label: "Submissions" },
        ]}
      />
      <div className="flex flex-col gap-6">
        <HomeworkSummary
          title="Homework"
          items={[
            { label: "Class (Section)", value: view.classSection },
            { label: "Subject", value: view.subjectName },
            {
              label: "Type",
              value: (
                <HomeworkTypeBadge type={view.type} label={view.typeLabel} />
              ),
            },
            { label: "Marks", value: view.marks },
            { label: "Date", value: view.date },
            { label: "Submission Date", value: view.submissionDate },
            {
              label: M.submitted,
              value: M.submittedOf(view.submitted, view.rows.length),
            },
          ]}
        />
        <SubmissionsTable
          key={versionOf(view)}
          view={view}
          listHref={HOMEWORK_PATH[role]}
          saveMarks={saveDocumentMarks.bind(null, view.homeworkId)}
          loadAnswers={loadSubmissionAnswers.bind(null, view.homeworkId)}
          saveAnswers={saveAnswerMarks.bind(null, view.homeworkId)}
        />
      </div>
    </>
  );
}
