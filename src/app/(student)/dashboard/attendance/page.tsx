// S-10 Attendance: PRD §4.5, Student Dashboard/Attendance 2.png. The
// student's own daily attendance in the current session only: the student
// comes from the session's user, never from the URL (CLAUDE.md §6);
// ?view=, ?month= and ?date= only choose what to show. Printed, only the
// sheet shows, on A4 landscape.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { STUDENT_ATTENDANCE_PATH } from "@/features/attendance/entities";
import { StudentAttendance } from "@/features/attendance/student-attendance/components/student-attendance";
import { StudentFilters } from "@/features/attendance/student-attendance/components/student-filters";
import { getStudentAttendance } from "@/features/attendance/student-attendance/queries";
import { parseStudentSearch } from "@/features/attendance/student-attendance/schemas";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { CLASS_ROUTINE_MESSAGES } from "@/features/routines/class-routine/rules";
import { getStudentClassSection } from "@/features/students/enrollment";
import { formatDateTime, todayAtSchool } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Attendance" };

// The month's days run across an A4 landscape page (PRD §8.3).
const PRINT_PAGE =
  "@media print { @page { size: A4 landscape; margin: 12mm; } }";

export default async function StudentAttendancePage({
  searchParams,
}: PageProps<"/dashboard/attendance">) {
  const { user } = await requireRole("student");
  const params = await searchParams;
  const session = await getWorkingSession();
  const today = todayAtSchool();
  const parsed = parseStudentSearch(params, today);
  // Not enrolled: no session, or no enrollment in it.
  const enrolled =
    session !== null &&
    (await getStudentClassSection(user.id, session.id)) !== null;
  const attendance =
    enrolled && parsed.search
      ? await getStudentAttendance(user.id, session.id, parsed.search)
      : null;
  const header = (
    <div className="print:hidden">
      <PageHeader
        title="Attendance"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.student },
          { label: "Attendance" },
        ]}
      />
    </div>
  );
  if (!enrolled) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={CLASS_ROUTINE_MESSAGES.notEnrolled} message="" />
        </Card>
      </>
    );
  }

  const { page, perPage } = parsePageRequest(params);
  const searchKey = JSON.stringify([parsed.values, parsed.errors]);
  return (
    <>
      <style>{PRINT_PAGE}</style>
      {header}
      <div className="flex flex-col gap-6">
        <Card className="print:hidden">
          <CardHeader title="Filtering" />
          <StudentFilters
            key={searchKey}
            path={STUDENT_ATTENDANCE_PATH}
            values={parsed.values}
            errors={parsed.errors}
            today={today}
          />
        </Card>
        {attendance ? (
          <StudentAttendance
            key={searchKey}
            attendance={attendance}
            page={page}
            perPage={perPage}
            printedAt={formatDateTime(new Date())}
          />
        ) : null}
      </div>
    </>
  );
}
