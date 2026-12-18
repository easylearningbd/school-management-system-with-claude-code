// The signed-in student's own class and section in a session: the one place
// a student page finds them (S-02 My Subjects, S-05 Exam Routine). Only the
// session's user and the session are inputs, so no class, section or
// student id can come from the URL, a query string or a form (CLAUDE.md §6).
import "server-only";
import { prisma } from "@/lib/db";

export type StudentClassSection = { classId: number; sectionId: number };

/**
 * The enrollment of the student whose login is `userId` in `sessionId`, or
 * null when they have none (or no student record: a self-registered
 * student).
 */
export async function getStudentClassSection(
  userId: string,
  sessionId: number,
): Promise<StudentClassSection | null> {
  return prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: { classId: true, sectionId: true },
  });
}
