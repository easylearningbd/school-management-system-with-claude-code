// S-03 Class Routine: PRD §4.5, Student Dashboard/Class Routine.png. The
// student's own routine only: the class, section and shift come from their
// enrollment in the current session, never from the URL (CLAUDE.md §6).
// Their shift's periods and those without a shift.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { StudentRoutine } from "@/features/routines/class-routine/components/student-routine";
import { studentClassRoutine } from "@/features/routines/class-routine/queries";
import { CLASS_ROUTINE_MESSAGES as M } from "@/features/routines/class-routine/rules";
import { formatDateTime } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Class Routine" };

// The routine is wide: it prints across an A4 page (PRD §8.3).
const PRINT_PAGE =
  "@media print { @page { size: A4 landscape; margin: 12mm; } }";

export default async function StudentClassRoutinePage() {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const routine = session
    ? await studentClassRoutine(user.id, session.id)
    : null;
  return (
    <>
      <style>{PRINT_PAGE}</style>
      <div className="print:hidden">
        <PageHeader
          title="Class Routine"
          breadcrumb={[
            { label: "Home", href: DASHBOARD_PATH.student },
            { label: "Class Routine" },
          ]}
        />
      </div>
      {routine ? (
        <StudentRoutine
          routine={routine}
          printedAt={formatDateTime(new Date())}
        />
      ) : (
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      )}
    </>
  );
}
