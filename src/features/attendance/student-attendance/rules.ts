// S-10 Attendance (Student Dashboard/Attendance 2.png): the PDF's name.
// Pure.
import { fileNamePart } from "@/features/routines/class-routine/rules";

/** "attendance-2023316-2026-01.pdf": the student's admission no and month. */
export function studentAttendancePdfName(
  admissionNo: string,
  month: string,
): string {
  return `attendance-${fileNamePart(admissionNo)}-${month}.pdf`;
}
