// A save changes what every attendance page shows (the entry pages'
// statistics, the reports, the student's own page), so each save refreshes
// all of them.
import { revalidatePath } from "next/cache";
import { STUDENT_ATTENDANCE_PATH } from "./entities";

/** Both editors' attendance pages and the students' (S-10). */
export function refreshAttendancePages(): void {
  revalidatePath("/admin/attendance", "layout");
  revalidatePath("/teacher/attendance", "layout");
  revalidatePath(STUDENT_ATTENDANCE_PATH, "layout");
}
