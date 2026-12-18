// S-06 one homework of the student (PRD §4.5; no design, our design
// system): its details and the teacher's file, then the submit form while
// it is open, the student's submission once sent, or "The submission date
// has passed." Another class's, an inactive or an unknown homework is a
// 404: the class and section come from the student's own enrollment.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  HomeworkDocumentLink,
  HomeworkTypeBadge,
} from "@/features/homework/components/homework-cells";
import { HomeworkSummary } from "@/features/homework/components/homework-summary";
import { HOMEWORK_PATH } from "@/features/homework/entities";
import { submitHomework } from "@/features/homework/student-homework/actions";
import { SubmissionStatus } from "@/features/homework/student-homework/components/submission-status";
import { SubmitHomeworkForm } from "@/features/homework/student-homework/components/submit-homework-form";
import { SubmittedHomework } from "@/features/homework/student-homework/components/submitted-homework";
import {
  getStudentHomework,
  studentHomeworkClassSection,
} from "@/features/homework/student-homework/queries";
import { STUDENT_HOMEWORK_MESSAGES as M } from "@/features/homework/student-homework/rules";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Homework" };

export default async function StudentHomeworkDetailPage({
  params,
}: PageProps<"/dashboard/homework/[id]">) {
  const { user } = await requireRole("student");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const classSection = session
    ? await studentHomeworkClassSection(user.id, session.id)
    : null;
  if (!session || !classSection) notFound();
  const homework = await getStudentHomework(
    user.id,
    session.id,
    classSection,
    id,
  );
  if (!homework) notFound();

  return (
    <>
      <PageHeader
        title="Homework"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.student },
          { label: "Homework", href: HOMEWORK_PATH.student },
          { label: "Details" },
        ]}
      />
      <div className="flex flex-col gap-6">
        <HomeworkSummary
          title={homework.subjectName}
          action={
            <HomeworkTypeBadge
              type={homework.type}
              label={homework.typeLabel}
            />
          }
          items={[
            { label: "Date", value: homework.date },
            { label: "Submission Date", value: homework.submissionDate },
            { label: "Marks", value: homework.marks },
            {
              label: "Status",
              value: (
                <SubmissionStatus
                  submitted={homework.submission !== null}
                  evaluatedMarks={homework.submission?.evaluatedMarks ?? null}
                />
              ),
            },
            {
              label: "Description",
              value: homework.description ?? "—",
              wide: true,
            },
            {
              label: "Document",
              value: (
                <HomeworkDocumentLink
                  document={homework.document}
                  name={homework.name}
                />
              ),
              wide: true,
            },
          ]}
        />
        {homework.state === "SUBMITTED" ? (
          <SubmittedHomework homework={homework} />
        ) : homework.state === "OPEN" ? (
          <SubmitHomeworkForm
            homework={{ type: homework.type, questions: homework.questions }}
            submit={submitHomework.bind(null, homework.id)}
          />
        ) : (
          <Alert tone="warning" title={M.deadlinePassed} />
        )}
      </div>
    </>
  );
}
