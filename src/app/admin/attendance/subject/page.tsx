// A-38 Subject Attendance: PRD §4.3, Admin Dashboard/Subject Attendance
// 2.png. The same page as the teacher's (OQ-21); separate from daily
// attendance (OQ-39); ?date=, ?class=, ?section=, ?subject=.
import type { Metadata } from "next";
import { AttendanceEntryPage } from "@/features/attendance/components/attendance-entry-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Subject Attendance" };

export default async function AdminSubjectAttendancePage({
  searchParams,
}: PageProps<"/admin/attendance/subject">) {
  await requireRole("admin");
  return (
    <AttendanceEntryPage
      role="admin"
      kind="subject"
      searchParams={await searchParams}
    />
  );
}
