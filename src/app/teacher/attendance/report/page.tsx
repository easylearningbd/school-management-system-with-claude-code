// T-15 Attendance report: PRD §4.4, the admin's Daily Attendance Report
// 2.png (OQ-21: teachers have the admins' rights), at
// /teacher/attendance/report.
import type { Metadata } from "next";
import { AttendanceReportPage } from "@/features/attendance/report/components/report-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Daily Attendance Report" };

export default async function TeacherAttendanceReportPage({
  searchParams,
}: PageProps<"/teacher/attendance/report">) {
  await requireRole("teacher");
  return (
    <AttendanceReportPage role="teacher" searchParams={await searchParams} />
  );
}
