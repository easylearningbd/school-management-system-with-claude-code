// T-03 Daily Attendance: PRD §4.4, Admin Dashboard/Daily Attendance 2.png.
// The same page as the admin's A-37 (OQ-21); ?class=, ?section=,
// ?department=, ?date=.
import type { Metadata } from "next";
import { AttendanceEntryPage } from "@/features/attendance/components/attendance-entry-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Daily Attendance" };

export default async function TeacherDailyAttendancePage({
  searchParams,
}: PageProps<"/teacher/attendance/daily">) {
  await requireRole("teacher");
  return (
    <AttendanceEntryPage
      role="teacher"
      kind="daily"
      searchParams={await searchParams}
    />
  );
}
