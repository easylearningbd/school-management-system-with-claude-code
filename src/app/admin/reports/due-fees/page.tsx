// A-60 Due Fees: PRD §4.3 Reports ▸ Report, Admin Dashboard/Due Fees 2.png
// (BR-F5). Admin only. The working session's unpaid fees whose due date is
// before today (school time), filtered by Class, Section and Fees Type in
// the URL (none: every due fee), with today's fine. Printed, only the
// report's sheet shows, on A4 portrait.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { DueFeesFilters } from "@/features/reports/due-fees/components/due-fees-filters";
import { DueFeesReport } from "@/features/reports/due-fees/components/due-fees-report";
import {
  dueFeesTypeChoices,
  getDueFeesReport,
} from "@/features/reports/due-fees/queries";
import { dueFeesPdfName } from "@/features/reports/due-fees/rules";
import { parseDueFeesSearch } from "@/features/reports/due-fees/schemas";
import { studentListClasses } from "@/features/students/students/queries";
import { formatDateTime, todayAtSchool } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Due Fees" };

const PRINT_PAGE =
  "@media print { @page { size: A4 portrait; margin: 12mm; } }";

export default async function DueFeesPage({
  searchParams,
}: PageProps<"/admin/reports/due-fees">) {
  await requireRole("admin");
  const header = (
    <div className="print:hidden">
      <PageHeader
        title="Due Fees"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Due Fees" },
        ]}
      />
    </div>
  );
  const session = await getWorkingSession();
  if (!session) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={SESSION_MESSAGES.none} message="" />
        </Card>
      </>
    );
  }

  const today = todayAtSchool();
  const [classes, types] = await Promise.all([
    studentListClasses(),
    dueFeesTypeChoices(session.id),
  ]);
  const parsed = parseDueFeesSearch(await searchParams, { classes, types });
  const report = await getDueFeesReport(session.id, parsed.search, today);
  // A new search mounts the cards again with its values.
  const searchKey = JSON.stringify(parsed.values);

  return (
    <>
      <style>{PRINT_PAGE}</style>
      {header}
      <div className="flex flex-col gap-6">
        <Card className="print:hidden">
          <CardHeader title="Filtering" />
          <DueFeesFilters
            key={searchKey}
            classes={classes}
            types={types}
            values={parsed.values}
          />
        </Card>
        <DueFeesReport
          key={searchKey}
          report={report}
          meta={parsed.meta}
          fileName={dueFeesPdfName(today)}
          printedAt={formatDateTime(new Date())}
        />
      </div>
    </>
  );
}
