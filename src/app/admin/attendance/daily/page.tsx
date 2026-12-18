// A-37 Daily Attendance: PRD §4.3, Admin Dashboard/Daily Attendance 2.png.
// The same page as the teacher's T-03 (OQ-21); ?class=, ?section=,
// ?department=, ?date=.
import type { Metadata } from "next";
import { AttendanceEntryPage } from "@/features/attendance/components/attendance-entry-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Daily Attendance" };

export default async function AdminDailyAttendancePage({
  searchParams,
}: PageProps<"/admin/attendance/daily">) {
  await requireRole("admin");
  return (
    <AttendanceEntryPage
      role="admin"
      kind="daily"
      searchParams={await searchParams}
    />
  );
}
