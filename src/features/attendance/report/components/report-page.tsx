// A-39 / T-15 Daily Attendance Report: one page for admins and teachers
// (OQ-21). Each route checks its own role and renders this. Session-scoped:
// the working session's records (the admin's top-bar session, the current
// one for teachers). Printed, only the report's sheet shows, on A4
// landscape.
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { formatDateTime, todayAtSchool } from "@/lib/format";
import { parsePageRequest, type SearchParams } from "@/lib/pagination";
import { getWorkingSession } from "@/lib/session";
import { ATTENDANCE_PATH, type AttendanceEditorRole } from "../../entities";
import { getAttendanceReport } from "../queries";
import { parseReportSearch } from "../schemas";
import { AttendanceReport } from "./attendance-report";
import { ReportFilters } from "./report-filters";

// The report is wide: it prints across an A4 landscape page (PRD §8.3).
const PRINT_PAGE =
  "@media print { @page { size: A4 landscape; margin: 12mm; } }";

export async function AttendanceReportPage({
  role,
  searchParams,
}: {
  role: AttendanceEditorRole;
  searchParams: SearchParams;
}) {
  const header = (
    <div className="print:hidden">
      <PageHeader
        title="Attendance"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "Attendance" },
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
  const classes = await classSectionChoices();
  const parsed = parseReportSearch(searchParams, { classes }, today);
  const search = parsed.search;
  const chosen = search
    ? classes.find((choice) => choice.id === search.classId)
    : undefined;
  const report =
    search && chosen
      ? await getAttendanceReport(role, session.id, search, {
          className: chosen.label,
          sectionName:
            chosen.sections.find((s) => s.id === search.sectionId)?.label ?? "",
        })
      : null;
  const { page, perPage } = parsePageRequest(searchParams);
  // A new search (or an odd URL) mounts the card again with its values.
  const searchKey = JSON.stringify([parsed.values, parsed.errors]);

  return (
    <>
      <style>{PRINT_PAGE}</style>
      {header}
      <div className="flex flex-col gap-6">
        <Card className="print:hidden">
          <CardHeader title="Filtering" />
          <ReportFilters
            key={searchKey}
            path={ATTENDANCE_PATH[role].report}
            classes={classes}
            values={parsed.values}
            errors={parsed.errors}
            today={today}
          />
        </Card>
        {report ? (
          <AttendanceReport
            key={searchKey}
            report={report}
            page={page}
            perPage={perPage}
            printedAt={formatDateTime(new Date())}
          />
        ) : null}
      </div>
    </>
  );
}
