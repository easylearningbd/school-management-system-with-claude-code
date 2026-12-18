// A-39 Daily Attendance Report: PRD §4.3, Admin Dashboard/Daily Attendance
// Report 2.png. The page is shared with teachers (T-15, OQ-21).
import type { Metadata } from "next";
import { AttendanceReportPage } from "@/features/attendance/report/components/report-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Daily Attendance Report" };

export default async function AdminAttendanceReportPage({
  searchParams,
}: PageProps<"/admin/attendance/report">) {
  await requireRole("admin");
  return (
    <AttendanceReportPage role="admin" searchParams={await searchParams} />
  );
}
