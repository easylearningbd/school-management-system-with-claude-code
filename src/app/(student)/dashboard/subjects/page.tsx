// S-02 Subject: PRD §4.5, Subject 2.png. The student's own subjects and
// teachers: the class and section come from their enrollment in the current
// session, never from the URL (CLAUDE.md §6). Read on every visit (the page
// is dynamic: it reads the session), so Subject Assign changes show at once.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { StudentSubjectsTable } from "@/features/academic/student-subjects/components/student-subjects-table";
import { listStudentSubjects } from "@/features/academic/student-subjects/queries";
import { STUDENT_SUBJECTS_MESSAGES as M } from "@/features/academic/student-subjects/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { CLASS_ROUTINE_MESSAGES } from "@/features/routines/class-routine/rules";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Subject" };

export default async function StudentSubjectsPage() {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const rows = session ? await listStudentSubjects(user.id, session.id) : null;
  return (
    <>
      <PageHeader
        title="Subject"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.student },
          { label: "Subject" },
        ]}
      />
      {rows === null ? (
        <Card>
          <EmptyState title={CLASS_ROUTINE_MESSAGES.notEnrolled} message="" />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <CardHeader title="Subject" />
          <EmptyState title={M.noSubjects} message="" />
        </Card>
      ) : (
        <StudentSubjectsTable rows={rows} />
      )}
    </>
  );
}
