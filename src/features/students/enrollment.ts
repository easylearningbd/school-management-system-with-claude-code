// The signed-in student's own class and section in a session: the one place
// a student page finds them (S-02 My Subjects, S-05 Exam Routine, S-06
// Homework and its files). Only the
// session's user and the session are inputs, so no class, section or
// student id can come from the URL, a query string or a form (CLAUDE.md §6).
// studentClassSections takes a student id: S-09 gives the session user's,
// Student Details the one its page has already checked.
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

/** A class-section a student had in a session, with their roll there. */
export type SessionClassSection = {
  classId: number;
  sectionId: number;
  rollNo: number;
  className: string;
  sectionName: string;
  /** true: their enrollment now; false: one they left (SAME promotion). */
  current: boolean;
};

/**
 * The class-sections student `studentId` had in `sessionId`: their
 * enrollment first, then those they left through a promotion within the
 * session (A-34 SAME), newest first, each once and with the roll they had
 * there. Empty when they have no enrollment in the session. Their results
 * (Result tab, S-09) come from these, so a move keeps the marks of the
 * class-section left.
 */
export async function studentClassSections(
  studentId: number,
  sessionId: number,
): Promise<SessionClassSection[]> {
  const [enrollment, moves] = await Promise.all([
    prisma.studentEnrollment.findUnique({
      where: { studentId_sessionId: { studentId, sessionId } },
      select: {
        classId: true,
        sectionId: true,
        rollNo: true,
        class: { select: { name: true } },
        section: { select: { name: true } },
      },
    }),
    prisma.studentPromotion.findMany({
      where: { studentId, fromSessionId: sessionId, toSessionId: sessionId },
      orderBy: [{ promotedAt: "desc" }, { id: "desc" }],
      select: {
        fromClassId: true,
        fromSectionId: true,
        fromRollNo: true,
        fromClass: { select: { name: true } },
        fromSection: { select: { name: true } },
      },
    }),
  ]);
  if (!enrollment) return [];
  const places: SessionClassSection[] = [
    {
      classId: enrollment.classId,
      sectionId: enrollment.sectionId,
      rollNo: enrollment.rollNo,
      className: enrollment.class.name,
      sectionName: enrollment.section.name,
      current: true,
    },
  ];
  for (const move of moves) {
    const seen = places.some(
      (place) =>
        place.classId === move.fromClassId &&
        place.sectionId === move.fromSectionId,
    );
    if (seen) continue;
    places.push({
      classId: move.fromClassId,
      sectionId: move.fromSectionId,
      rollNo: move.fromRollNo,
      className: move.fromClass.name,
      sectionName: move.fromSection.name,
      current: false,
    });
  }
  return places;
}

/**
 * The class-section in which the student gets homework (OQ-10): their
 * enrollment in `sessionId` when both the enrollment and the student are
 * ACTIVE; otherwise null.
 */
export async function getHomeworkClassSection(
  userId: string,
  sessionId: number,
): Promise<StudentClassSection | null> {
  return prisma.studentEnrollment.findFirst({
    where: {
      sessionId,
      status: "ACTIVE",
      student: { userId, status: "ACTIVE" },
    },
    select: { classId: true, sectionId: true },
  });
}
