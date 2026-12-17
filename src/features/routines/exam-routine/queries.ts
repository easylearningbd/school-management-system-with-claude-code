// Reads for the Exam Routine pages (A-16/A-17, T-06/T-07, S-05).
// Session-scoped [S]: every read takes the working session (BR-G4). Callers
// check the role first; teachers read through teacherExamRoutineScope.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { teacherExamRoutineScope } from "@/lib/permissions";
import { compareRooms, compareSlots, slotLabel } from "../class-routine/rules";
import { EXAM_ROUTINE_PATH, type RoutineEditorRole } from "../entities";
import { examSubjectsKey, sortPapers, type SheetPaper } from "./rules";

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** A row of the list (A-16, T-06). */
export type ExamRoutineRow = {
  id: number;
  classId: number;
  sectionId: number;
  examTypeId: number;
  className: string;
  sectionName: string;
  examTypeName: string;
  /** "YYYY-MM-DD" */
  examDate: string;
};

/** One exam (every date of a class-section's exam type), as the View modal and the PDF show it. */
export type ExamSheet = {
  className: string;
  sectionName: string;
  examTypeName: string;
  /** By date, then start time. */
  papers: SheetPaper[];
};

export function scopeOf(role: RoutineEditorRole): Prisma.ExamRoutineWhereInput {
  return role === "teacher" ? teacherExamRoutineScope() : {};
}

/** The working session's routines, newest date first, then class and section. */
export async function listExamRoutines(
  role: RoutineEditorRole,
  sessionId: number | null,
  searchParams: SearchParams,
): Promise<ListPage<ExamRoutineRow>> {
  const where: Prisma.ExamRoutineWhereInput = {
    // id -1 matches nothing: no session, no routines.
    sessionId: sessionId ?? -1,
    ...scopeOf(role),
  };
  return listPage(
    EXAM_ROUTINE_PATH[role],
    searchParams,
    () => prisma.examRoutine.count({ where }),
    async ({ skip, take }) => {
      const rows = await prisma.examRoutine.findMany({
        where,
        orderBy: [
          { examDate: "desc" },
          { class: { name: "asc" } },
          { section: { name: "asc" } },
          { id: "asc" },
        ],
        skip,
        take,
        select: {
          id: true,
          classId: true,
          sectionId: true,
          examTypeId: true,
          examDate: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
          examType: { select: { name: true } },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        classId: row.classId,
        sectionId: row.sectionId,
        examTypeId: row.examTypeId,
        className: row.class.name,
        sectionName: row.section.name,
        examTypeName: row.examType.name,
        examDate: toIsoDate(row.examDate),
      }));
    },
  );
}

/**
 * Every paper of one exam in the session, or null when the class-section has
 * no routine of that exam type. Shared by the View modal, the PDF and the
 * student's page.
 */
export async function examSheet(
  sessionId: number,
  key: { classId: number; sectionId: number; examTypeId: number },
  scope: Prisma.ExamRoutineWhereInput = {},
): Promise<ExamSheet | null> {
  const routines = await prisma.examRoutine.findMany({
    where: { sessionId, ...key, ...scope },
    select: {
      examDate: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      examType: { select: { name: true } },
      papers: {
        select: {
          timeScheduleId: true,
          subject: { select: { name: true } },
          timeSchedule: { select: { startTime: true, endTime: true } },
          classRoom: { select: { roomNo: true } },
        },
      },
    },
  });
  const first = routines[0];
  if (!first) return null;
  return {
    className: first.class.name,
    sectionName: first.section.name,
    examTypeName: first.examType.name,
    papers: sortPapers(
      routines.flatMap((routine) =>
        routine.papers.map((paper) => ({
          examDate: toIsoDate(routine.examDate),
          timeScheduleId: paper.timeScheduleId,
          startTime: paper.timeSchedule.startTime,
          endTime: paper.timeSchedule.endTime,
          subjectName: paper.subject.name,
          roomNo: paper.classRoom.roomNo,
        })),
      ),
    ),
  };
}

/** A saved routine as the Edit page fills it in. */
export type ExamRoutineForEdit = {
  id: number;
  classId: number;
  sectionId: number;
  examTypeId: number;
  examDate: string;
  rows: { subjectId: number; timeScheduleId: number; classRoomId: number }[];
};

/** The routine `id` of the working session (and the teacher scope), or null: 404. */
export async function getExamRoutineForEdit(
  role: RoutineEditorRole,
  sessionId: number,
  id: number,
): Promise<ExamRoutineForEdit | null> {
  const routine = await prisma.examRoutine.findFirst({
    where: { id, sessionId, ...scopeOf(role) },
    select: {
      id: true,
      classId: true,
      sectionId: true,
      examTypeId: true,
      examDate: true,
      papers: {
        select: {
          subjectId: true,
          timeScheduleId: true,
          classRoomId: true,
          timeSchedule: { select: { startTime: true, endTime: true } },
        },
      },
    },
  });
  if (!routine) return null;
  return {
    id: routine.id,
    classId: routine.classId,
    sectionId: routine.sectionId,
    examTypeId: routine.examTypeId,
    examDate: toIsoDate(routine.examDate),
    rows: routine.papers
      .sort((a, b) =>
        a.timeSchedule.startTime.localeCompare(b.timeSchedule.startTime),
      )
      .map((paper) => ({
        subjectId: paper.subjectId,
        timeScheduleId: paper.timeScheduleId,
        classRoomId: paper.classRoomId,
      })),
  };
}

export type ExamRoutineFormOptions = {
  classes: ClassSectionChoice[];
  /** The active exam types (and an edited routine's own, while inactive). */
  examTypes: Choice[];
  /** The active Exam slots, by start time: a row's Time ("09:00 - 09:59"). */
  slots: Choice[];
  /** The active rooms (and an edited routine's own, while inactive), by Room No. */
  rooms: Choice[];
  /** Each class-section's active Subject Assign subjects, keyed "classId:sectionId". */
  subjects: Record<string, Choice[]>;
};

/** The Add and Edit pages' choices; `saved` is the routine being edited. */
export async function examRoutineFormOptions(
  sessionId: number | null,
  saved: ExamRoutineForEdit | null = null,
): Promise<ExamRoutineFormOptions> {
  const savedRooms = saved?.rows.map((row) => row.classRoomId) ?? [];
  const [classes, examTypes, slots, rooms, assigns] = await Promise.all([
    classSectionChoices(
      saved
        ? { classId: saved.classId, sectionId: saved.sectionId }
        : undefined,
    ),
    prisma.examType.findMany({
      where: saved
        ? { OR: [{ status: "ACTIVE" }, { id: saved.examTypeId }] }
        : { status: "ACTIVE" },
      orderBy: { id: "asc" },
      select: { id: true, name: true, status: true },
    }),
    prisma.timeSchedule.findMany({
      where: { type: "EXAM", status: "ACTIVE" },
      select: { id: true, startTime: true, endTime: true },
    }),
    prisma.classRoom.findMany({
      where: { OR: [{ status: "ACTIVE" }, { id: { in: savedRooms } }] },
      select: { id: true, roomNo: true, status: true },
    }),
    prisma.subjectAssign.findMany({
      // id -1 matches nothing: no session, no Subject Assign.
      where: { sessionId: sessionId ?? -1, status: "ACTIVE" },
      select: {
        classId: true,
        sectionId: true,
        items: {
          where: { subject: { status: "ACTIVE" } },
          select: { subject: { select: { id: true, name: true } } },
        },
      },
    }),
  ]);
  const subjects: Record<string, Choice[]> = {};
  for (const assign of assigns) {
    subjects[examSubjectsKey(assign.classId, assign.sectionId)] = assign.items
      .map((item) => ({ id: item.subject.id, label: item.subject.name }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
  }
  return {
    classes,
    examTypes: examTypes.map((type) => ({
      id: type.id,
      label: type.status === "ACTIVE" ? type.name : `${type.name} (Inactive)`,
    })),
    slots: slots
      .sort(compareSlots)
      .map((slot) => ({ id: slot.id, label: slotLabel(slot) })),
    rooms: rooms.sort(compareRooms).map((room) => ({
      id: room.id,
      label:
        room.status === "ACTIVE" ? room.roomNo : `${room.roomNo} (Inactive)`,
    })),
    subjects,
  };
}

/** The exam types a student can look up (S-05): the active ones. */
export async function activeExamTypeChoices(): Promise<Choice[]> {
  const types = await prisma.examType.findMany({
    where: { status: "ACTIVE" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  return types.map((type) => ({ id: type.id, label: type.name }));
}

/**
 * S-05: the student's own enrollment in the session (class and section from
 * the session's user, never from the URL), or null when they have none.
 */
export async function studentExamEnrollment(
  userId: string,
  sessionId: number,
): Promise<{ classId: number; sectionId: number } | null> {
  return prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: { classId: true, sectionId: true },
  });
}

/**
 * S-05: the signed-in student's exam of `examTypeId`, for their own
 * class-section only. Any class or section a caller might pass is ignored:
 * the only inputs are the user, the session and the exam type.
 */
export async function studentExamSheet(
  userId: string,
  sessionId: number,
  examTypeId: number,
): Promise<ExamSheet | null> {
  const enrollment = await studentExamEnrollment(userId, sessionId);
  if (!enrollment) return null;
  return examSheet(sessionId, { ...enrollment, examTypeId });
}
