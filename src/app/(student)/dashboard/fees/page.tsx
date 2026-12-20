// S-04 Fees: PRD §4.5, Student Dashboard/Fees.png. The student's own fees
// in the current session, with the cards and table of Student Details ▸
// Fees: the Fees Overview, then the "Fees" card by due date with today's
// fine (BR-F2). The student comes from the signed-in login, never the URL
// (CLAUDE.md §6). The design's Details and Action columns wait for Fees
// Collect (OQ-12, OQ-13). Not enrolled this session: the message.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { FeesOverview } from "@/features/fees/student-fees/components/fees-overview";
import { StudentFeesCard } from "@/features/fees/student-fees/components/student-fees-table";
import { myStudentFees } from "@/features/fees/student-fees/queries";
import { CLASS_ROUTINE_MESSAGES as M } from "@/features/routines/class-routine/rules";
import { parsePageRequest } from "@/lib/pagination";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fees" };

export default async function MyFeesPage({
  searchParams,
}: PageProps<"/dashboard/fees">) {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const fees = session
    ? await myStudentFees(
        user.id,
        session.id,
        parsePageRequest(await searchParams),
      )
    : null;
  const header = (
    <PageHeader
      title="Fees"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Fees" },
      ]}
    />
  );
  if (!fees) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      </>
    );
  }
  return (
    <>
      {header}
      <FeesOverview totals={fees.totals} level={2} />
      <StudentFeesCard page={fees.page} />
    </>
  );
}
