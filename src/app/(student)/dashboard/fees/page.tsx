// S-04 Fees: PRD §4.5, Student Dashboard/Fees.png. The student's own fees
// in the current session: the Fees Overview of Student Details ▸ Fees, then
// the "Fees" card by due date with the design's columns (an unpaid fee
// with today's fine, a paid one with its payment's figures and Details,
// BR-F2). The student comes from the signed-in login, never the URL
// (CLAUDE.md §6). View only: the design's Action column waits for online
// payment (OQ-13). Not enrolled this session: the message.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { FeesOverview } from "@/features/fees/student-fees/components/fees-overview";
import { MyFeesCard } from "@/features/fees/student-fees/components/student-fees-table";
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
      <MyFeesCard page={fees.page} />
    </>
  );
}
