// S-02 My Subjects: the server-only read. The student and their class and
// section come from the session's user only (CLAUDE.md §6); the page reads
// it on every visit, so a change in Subject Assign shows at once.
import "server-only";
import { getStudentClassSection } from "@/features/students/enrollment";
import { prisma } from "@/lib/db";
import { studentSubjectRows, type StudentSubjectRow } from "./rules";

/**
 * The subjects of the ACTIVE Subject Assign of the signed-in student's
 * class-section in `sessionId`, only ACTIVE subjects, by code. null when the
 * student has no enrollment in the session; [] when there is no active
 * assign or no active subject in it. Optional subjects are listed like the
 * others (there is no per-student optional subject yet).
 */
export async function listStudentSubjects(
  userId: string,
  sessionId: number,
): Promise<StudentSubjectRow[] | null> {
  const enrollment = await getStudentClassSection(userId, sessionId);
  if (!enrollment) return null;
  const items = await prisma.subjectAssignItem.findMany({
    where: {
      subjectAssign: {
        sessionId,
        classId: enrollment.classId,
        sectionId: enrollment.sectionId,
        status: "ACTIVE",
      },
      subject: { status: "ACTIVE" },
    },
    select: {
      subject: { select: { name: true, code: true, type: true } },
      teacher: { select: { name: true, email: true } },
    },
  });
  return studentSubjectRows(items);
}
