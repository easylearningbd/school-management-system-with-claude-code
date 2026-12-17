// Reads for the Class Routine pages (A-14/A-15, T-04/T-05, S-03).
// Session-scoped [S]: every read takes the working session (BR-G4).
// Callers check the role first; teachers read through teacherRoutineScope.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { teacherRoutineScope } from "@/lib/permissions";
import type { RoutineEditorRole } from "../entities";
import {
  compareRooms,
  compareSlots,
  shownForShift,
  slotLabel,
  slotLabel12,
  slotText,
  type WeekdayValue,
} from "./rules";

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** A column of the calendar: a Class slot. */
export type RoutineSlot = {
  id: number;
  /** "09:00 - 09:59" */
  label: string;
  /** "09:00 – 09:59", for sentences. */
  text: string;
  /** "9:00 AM - 9:59 AM", the printable routine's columns. */
  label12: string;
  startTime: string;
  endTime: string;
  /** False for an inactive slot the routine still uses. */
  active: boolean;
};

/** A card of the calendar. */
export type RoutinePeriod = {
  id: number;
  day: WeekdayValue;
  timeScheduleId: number;
  subjectId: number;
  subjectName: string;
  teacherName: string;
  classRoomId: number;
  roomNo: string;
  shiftId: number | null;
};

/** A subject the period form offers, with the teacher it brings (OQ-18). */
export type RoutineSubject = {
  id: number;
  name: string;
  teacherName: string;
  /** The teacher is inactive staff: saving is refused (BR-P6). */
  teacherInactive: boolean;
  /** The subject is inactive: offered only to a period that has it (BR-G2). */
  inactive: boolean;
};

/** A room the period form offers. */
export type RoutineRoom = { id: number; roomNo: string; active: boolean };

/** A room in use at a day and slot, by any class-section of the session. */
export type BusyRoom = {
  day: WeekdayValue;
  timeScheduleId: number;
  classRoomId: number;
  periodId: number;
};

function scopeOf(role: RoutineEditorRole): Prisma.ClassRoutineWhereInput {
  return role === "teacher" ? teacherRoutineScope() : {};
}

function toSlot(slot: {
  id: number;
  startTime: string;
  endTime: string;
  status: "ACTIVE" | "INACTIVE";
}): RoutineSlot {
  return {
    id: slot.id,
    label: slotLabel(slot),
    text: slotText(slot),
    label12: slotLabel12(slot),
    startTime: slot.startTime,
    endTime: slot.endTime,
    active: slot.status === "ACTIVE",
  };
}

/**
 * The calendar's columns: the active Class slots, plus any inactive one the
 * class-section's routine still uses, by start time.
 */
async function routineSlots(usedSlotIds: readonly number[]) {
  const slots = await prisma.timeSchedule.findMany({
    where: {
      type: "CLASS",
      OR: [{ status: "ACTIVE" }, { id: { in: [...usedSlotIds] } }],
    },
    select: { id: true, startTime: true, endTime: true, status: true },
  });
  return slots.sort(compareSlots).map(toSlot);
}

const PERIOD_SELECT = {
  id: true,
  day: true,
  timeScheduleId: true,
  subjectId: true,
  classRoomId: true,
  shiftId: true,
  subject: { select: { name: true } },
  teacher: { select: { name: true } },
  classRoom: { select: { roomNo: true } },
} as const;

type PeriodRowOf = Prisma.ClassRoutineGetPayload<{
  select: typeof PERIOD_SELECT;
}>;

function toPeriod(period: PeriodRowOf): RoutinePeriod {
  return {
    id: period.id,
    day: period.day,
    timeScheduleId: period.timeScheduleId,
    subjectId: period.subjectId,
    subjectName: period.subject.name,
    teacherName: period.teacher.name,
    classRoomId: period.classRoomId,
    roomNo: period.classRoom.roomNo,
    shiftId: period.shiftId,
  };
}

/** The filters' choices: each class with its Class Setup sections, and the active shifts. */
export async function classRoutineFilterChoices(): Promise<{
  classes: ClassSectionChoice[];
  shifts: Choice[];
}> {
  const [classes, shifts] = await Promise.all([
    classSectionChoices(),
    prisma.shift.findMany({
      where: { status: "ACTIVE" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return {
    classes,
    shifts: shifts.map((shift) => ({ id: shift.id, label: shift.name })),
  };
}

/** The subjects of the class-section's Subject Assign in the session, by name. */
async function assignSubjects(
  sessionId: number,
  classId: number,
  sectionId: number,
): Promise<RoutineSubject[]> {
  const assign = await prisma.subjectAssign.findUnique({
    where: {
      sessionId_classId_sectionId: { sessionId, classId, sectionId },
    },
    select: {
      status: true,
      items: {
        select: {
          subject: { select: { id: true, name: true, status: true } },
          teacher: {
            select: { name: true, staff: { select: { status: true } } },
          },
        },
      },
    },
  });
  if (!assign || assign.status !== "ACTIVE") return [];
  return assign.items
    .map((item) => ({
      id: item.subject.id,
      name: item.subject.name,
      teacherName: item.teacher.name,
      teacherInactive: item.teacher.staff?.status === "INACTIVE",
      inactive: item.subject.status !== "ACTIVE",
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}

/** Every room, by Room No; the form offers the active ones (and a period's own). */
async function allRooms(): Promise<RoutineRoom[]> {
  const rooms = await prisma.classRoom.findMany({
    select: { id: true, roomNo: true, status: true },
  });
  return rooms.sort(compareRooms).map((room) => ({
    id: room.id,
    roomNo: room.roomNo,
    active: room.status === "ACTIVE",
  }));
}

/** The rooms every class-section of the session uses, by day and slot. */
async function busyRooms(sessionId: number): Promise<BusyRoom[]> {
  const periods = await prisma.classRoutine.findMany({
    where: { sessionId },
    select: { id: true, day: true, timeScheduleId: true, classRoomId: true },
  });
  return periods.map((period) => ({
    day: period.day,
    timeScheduleId: period.timeScheduleId,
    classRoomId: period.classRoomId,
    periodId: period.id,
  }));
}

export type ClassRoutineCalendar = {
  slots: RoutineSlot[];
  /** The periods the shift filter shows. */
  periods: RoutinePeriod[];
  subjects: RoutineSubject[];
  rooms: RoutineRoom[];
  busy: BusyRoom[];
};

/**
 * One class-section's routine in the session, as the calendar shows it:
 * the periods of the chosen shift and those without one (shownForShift).
 */
export async function classRoutineCalendar(
  role: RoutineEditorRole,
  sessionId: number,
  classId: number,
  sectionId: number,
  shiftId: number | null,
): Promise<ClassRoutineCalendar> {
  const saved = await prisma.classRoutine.findMany({
    where: { sessionId, classId, sectionId, ...scopeOf(role) },
    select: PERIOD_SELECT,
  });
  const [slots, subjects, rooms, busy] = await Promise.all([
    routineSlots(saved.map((period) => period.timeScheduleId)),
    assignSubjects(sessionId, classId, sectionId),
    allRooms(),
    busyRooms(sessionId),
  ]);
  return {
    slots,
    periods: saved
      .filter((period) => shownForShift(period.shiftId, shiftId))
      .map(toPeriod),
    subjects,
    rooms,
    busy,
  };
}

export type ClassRoutineAddOptions = {
  classes: ClassSectionChoice[];
  shifts: Choice[];
  /** The active Class slots, by start time: a row's Time. */
  slots: RoutineSlot[];
  rooms: RoutineRoom[];
  /** Each class-section's Subject Assign subjects, keyed "classId:sectionId". */
  subjects: Record<string, RoutineSubject[]>;
  busy: BusyRoom[];
};

/** The key of a class-section in ClassRoutineAddOptions.subjects. */
export function classSectionKey(classId: number, sectionId: number): string {
  return `${classId}:${sectionId}`;
}

/** The Add page's choices (A-15, T-05); no subjects without a working session. */
export async function classRoutineAddOptions(
  sessionId: number | null,
): Promise<ClassRoutineAddOptions> {
  const [filters, slots, rooms, assigns, busy] = await Promise.all([
    classRoutineFilterChoices(),
    routineSlots([]),
    allRooms(),
    prisma.subjectAssign.findMany({
      // id -1 matches nothing: no session, no Subject Assign.
      where: { sessionId: sessionId ?? -1, status: "ACTIVE" },
      select: {
        classId: true,
        sectionId: true,
        items: {
          select: {
            subject: { select: { id: true, name: true, status: true } },
            teacher: {
              select: { name: true, staff: { select: { status: true } } },
            },
          },
        },
      },
    }),
    sessionId === null ? [] : busyRooms(sessionId),
  ]);
  const subjects: Record<string, RoutineSubject[]> = {};
  for (const assign of assigns) {
    subjects[classSectionKey(assign.classId, assign.sectionId)] = assign.items
      .filter((item) => item.subject.status === "ACTIVE")
      .map((item) => ({
        id: item.subject.id,
        name: item.subject.name,
        teacherName: item.teacher.name,
        teacherInactive: item.teacher.staff?.status === "INACTIVE",
        inactive: false,
      }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  }
  return {
    ...filters,
    slots,
    rooms: rooms.filter((room) => room.active),
    subjects,
    busy,
  };
}

export type StudentClassRoutine = {
  className: string;
  sectionName: string;
  slots: RoutineSlot[];
  periods: RoutinePeriod[];
};

/**
 * S-03: the routine of the signed-in student's own enrollment in the
 * session, never one from the URL. Their shift's periods and those without
 * a shift (shownForShift). null when they have no enrollment (or no
 * student record: a self-registered student).
 */
export async function studentClassRoutine(
  userId: string,
  sessionId: number,
): Promise<StudentClassRoutine | null> {
  const enrollment = await prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: {
      classId: true,
      sectionId: true,
      shiftId: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  });
  if (!enrollment) return null;
  const saved = await prisma.classRoutine.findMany({
    where: {
      sessionId,
      classId: enrollment.classId,
      sectionId: enrollment.sectionId,
    },
    select: PERIOD_SELECT,
  });
  return {
    className: enrollment.class.name,
    sectionName: enrollment.section.name,
    slots: await routineSlots(saved.map((period) => period.timeScheduleId)),
    periods: saved
      .filter((period) => shownForShift(period.shiftId, enrollment.shiftId))
      .map(toPeriod),
  };
}
