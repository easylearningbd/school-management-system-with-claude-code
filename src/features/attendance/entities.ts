// Attendance pages (PRD §4.3 Attendance ▸, §4.4, §4.5, §5): A-37 Daily
// Attendance, A-38 Subject Attendance and A-39 Daily Attendance Report for
// admins, the same three for teachers (OQ-21: teachers have the admins'
// rights), and S-10 for students. Plain data, so the sidebar, the pages and
// client components can all use it.

/** The two areas that take attendance (OQ-21: teachers as admins). */
export type AttendanceEditorRole = "admin" | "teacher";

/** Which attendance an entry page takes (OQ-39: they are separate). */
export type AttendanceKind = "daily" | "subject";

export const ATTENDANCE_PATH = {
  admin: {
    daily: "/admin/attendance/daily",
    subject: "/admin/attendance/subject",
    report: "/admin/attendance/report",
  },
  teacher: {
    daily: "/teacher/attendance/daily",
    subject: "/teacher/attendance/subject",
    report: "/teacher/attendance/report",
  },
} as const;

/** S-10 the student's own attendance. */
export const STUDENT_ATTENDANCE_PATH = "/dashboard/attendance";
