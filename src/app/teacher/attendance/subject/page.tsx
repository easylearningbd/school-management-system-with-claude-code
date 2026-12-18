// Subject Attendance for teachers: PRD §4.4, Admin Dashboard/Subject
// Attendance 2.png. The same page as the admin's A-38 (OQ-21); separate
// from daily attendance (OQ-39); ?date=, ?class=, ?section=, ?subject=.
import type { Metadata } from "next";
import { AttendanceEntryPage } from "@/features/attendance/components/attendance-entry-page";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Subject Attendance" };

export default async function TeacherSubjectAttendancePage({
  searchParams,
}: PageProps<"/teacher/attendance/subject">) {
  await requireRole("teacher");
  return (
    <AttendanceEntryPage
      role="teacher"
      kind="subject"
      searchParams={await searchParams}
    />
  );
}
