// S-06 Homework: PRD §4.5, Student Dashboard/Homework 2.png. The student's
// own homework only: the class and section come from their enrollment in
// the current session, never from the URL (CLAUDE.md §6); ?subject= only
// narrows it to one of their subjects. Newest date first, 10 per page.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { StudentHomeworkList } from "@/features/homework/student-homework/components/student-homework-list";
import {
  chosenSubject,
  listStudentHomework,
  studentHomeworkClassSection,
  studentHomeworkSubjects,
} from "@/features/homework/student-homework/queries";
import { STUDENT_HOMEWORK_MESSAGES as M } from "@/features/homework/student-homework/rules";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Homework" };

export default async function StudentHomeworkPage({
  searchParams,
}: PageProps<"/dashboard/homework">) {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const classSection = session
    ? await studentHomeworkClassSection(user.id, session.id)
    : null;
  const header = (
    <PageHeader
      title="Homework"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Homework" },
      ]}
    />
  );
  if (!session || !classSection) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      </>
    );
  }
  const params = await searchParams;
  const subjects = await studentHomeworkSubjects(session.id, classSection);
  const list = await listStudentHomework(
    user.id,
    session.id,
    classSection,
    params,
    chosenSubject(params, subjects),
  );
  return (
    <>
      {header}
      <StudentHomeworkList list={list} subjects={subjects} />
    </>
  );
}
