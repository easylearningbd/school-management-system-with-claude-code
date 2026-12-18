// A-37/T-03 Daily Attendance and A-38 Subject Attendance: one page for
// admins and teachers (OQ-21). Each route checks its own role and renders
// this. Session-scoped: the working session's students and records (the
// admin's top-bar session, the current one for teachers).
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { todayAtSchool } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";
import { getWorkingSession } from "@/lib/session";
import { saveDailyAttendance, saveSubjectAttendance } from "../actions";
import {
  ATTENDANCE_PATH,
  type AttendanceEditorRole,
  type AttendanceKind,
} from "../entities";
import { attendanceOptions, getAttendanceSheet } from "../queries";
import { parseAttendanceSearch } from "../schemas";
import { AttendanceEntryForm } from "./attendance-entry-form";
import { AttendanceFilters } from "./attendance-filters";
import { AttendanceStats } from "./attendance-stats";

const TITLE: Record<AttendanceKind, string> = {
  daily: "Attendance",
  subject: "Subject Attendance",
};

export async function AttendanceEntryPage({
  role,
  kind,
  searchParams,
}: {
  role: AttendanceEditorRole;
  kind: AttendanceKind;
  searchParams: SearchParams;
}) {
  const title = TITLE[kind];
  const header = (
    <PageHeader
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: title },
      ]}
    />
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

  const options = await attendanceOptions(kind, session.id);
  const parsed = parseAttendanceSearch(
    kind,
    searchParams,
    options,
    todayAtSchool(),
  );
  const sheet = parsed.search
    ? await getAttendanceSheet(role, kind, session.id, parsed.search)
    : null;
  // A new search (or an odd URL) mounts the card again with its values.
  const searchKey = JSON.stringify([parsed.values, parsed.errors]);

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <AttendanceStats kind={kind} stats={sheet?.stats ?? null} />
        <Card>
          <CardHeader title="Filtering" />
          <AttendanceFilters
            key={searchKey}
            kind={kind}
            path={ATTENDANCE_PATH[role][kind]}
            options={options}
            values={parsed.values}
            errors={parsed.errors}
          />
        </Card>
        {parsed.search && sheet ? (
          <AttendanceEntryForm
            // After a save the grid starts again from the database.
            key={`${searchKey}:${sheet.version}`}
            kind={kind}
            search={parsed.search}
            sheet={sheet}
            save={
              kind === "daily" ? saveDailyAttendance : saveSubjectAttendance
            }
          />
        ) : null}
      </div>
    </>
  );
}
