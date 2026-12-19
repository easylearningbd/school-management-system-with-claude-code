// Reads for the attendance entry pages (A-37 Daily, A-38 Subject), shared
// by admins and teachers (OQ-21; OQ-2: teacherAttendanceScope).
// Session-scoped [S]: every read takes the working session. Callers check
// the role first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { studentsOnLeave } from "@/features/leave/on-leave";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { fromIsoDate } from "@/lib/format";
import { teacherAttendanceScope } from "@/lib/permissions";
import type { AttendanceEditorRole, AttendanceKind } from "./entities";
import {
  type AttendanceStatus,
  classSectionText,
  countByStatus,
  type RowStatus,
  startingStatus,
  type StatusCounts,
} from "./rules";
import { type AttendanceSearch, pairKey } from "./schemas";

export type Choice = { id: number; label: string };

/** The Filtering card's choices. */
export type AttendanceOptions = {
  /** Classes with an active setup and their sections (ClassSectionSelect). */
  classes: ClassSectionChoice[];
  /** Daily: the active departments, by name. */
  departments: Choice[];
  /**
   * Subject: for each class-section ("classId-sectionId"), the active
   * subjects of its active Subject Assign in the session, by name.
   */
  subjects: Record<string, Choice[]>;
};

export async function attendanceOptions(
  kind: AttendanceKind,
  sessionId: number,
): Promise<AttendanceOptions> {
  const [classes, departments, assigns] = await Promise.all([
    classSectionChoices(),
    kind === "daily"
      ? prisma.department.findMany({
          where: { status: "ACTIVE" },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true },
        })
      : [],
    kind === "subject"
      ? prisma.subjectAssign.findMany({
          where: { sessionId, status: "ACTIVE" },
          select: {
            classId: true,
            sectionId: true,
            items: {
              where: { subject: { status: "ACTIVE" } },
              select: { subject: { select: { id: true, name: true } } },
            },
          },
        })
      : [],
  ]);
  const subjects: Record<string, Choice[]> = {};
  for (const assign of assigns) {
    subjects[pairKey(assign.classId, assign.sectionId)] = assign.items
      .map(({ subject }) => ({ id: subject.id, label: subject.name }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
  }
  return {
    classes,
    departments: departments.map((d) => ({ id: d.id, label: d.name })),
    subjects,
  };
}

/** The enrollments `role` may take attendance for (OQ-2). */
function attendanceScope(
  role: AttendanceEditorRole,
): Prisma.StudentEnrollmentWhereInput {
  return role === "teacher" ? teacherAttendanceScope() : {};
}

export type ListedStudent = {
  studentId: number;
  name: string;
  rollNo: number;
  admissionNo: string;
  /** "One (A)" */
  classSection: string;
};

/**
 * The students an entry page lists (BR-T2): an ACTIVE enrollment in the
 * class-section in the session, an ACTIVE student, in the department when
 * one is chosen; by roll. The save actions list them again and refuse any
 * other student.
 */
export async function listAttendanceStudents(
  role: AttendanceEditorRole,
  sessionId: number,
  search: Pick<AttendanceSearch, "classId" | "sectionId" | "departmentId">,
): Promise<ListedStudent[]> {
  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      AND: [
        {
          sessionId,
          classId: search.classId,
          sectionId: search.sectionId,
          status: "ACTIVE",
          student: {
            status: "ACTIVE",
            ...(search.departmentId === null
              ? {}
              : { departmentId: search.departmentId }),
          },
        },
        attendanceScope(role),
      ],
    },
    orderBy: [{ rollNo: "asc" }, { id: "asc" }],
    select: {
      rollNo: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
        },
      },
    },
  });
  return enrollments.map((enrollment) => ({
    studentId: enrollment.student.id,
    name: `${enrollment.student.firstName} ${enrollment.student.lastName}`,
    rollNo: enrollment.rollNo,
    admissionNo: enrollment.student.admissionNo,
    classSection: classSectionText(
      enrollment.class.name,
      enrollment.section.name,
    ),
  }));
}

export type AttendanceSheetRow = ListedStudent & {
  /** startingStatus: the saved one, else Leave when on leave, else Present. */
  status: RowStatus;
  note: string;
  /** An APPROVED leave request covers the date: "On Leave" (BR-T5). */
  onLeave: boolean;
};

/** The figures of the Attendance Statistics cards (BR-T4). */
export type AttendanceStats = { total: number; counts: StatusCounts };

export type AttendanceSheet = {
  rows: AttendanceSheetRow[];
  /** Some listed student has a saved record: the "already taken" banner. */
  taken: boolean;
  /**
   * Daily: every saved record of the class-section on the date is
   * HOLIDAY (and there is one), so Holiday starts ticked.
   */
  holiday: boolean;
  stats: AttendanceStats;
  /** Changes with every save, so the form starts again from the database. */
  version: string;
};

type SavedRecord = {
  studentId: number;
  status: AttendanceStatus;
  note: string | null;
  updatedAt: Date;
};

/**
 * The grid of a search: the listed students with their saved status and
 * note for the date (and subject), who of them is on approved leave that
 * day, the statistics of those records, and whether the date is already a
 * holiday.
 */
export async function getAttendanceSheet(
  role: AttendanceEditorRole,
  kind: AttendanceKind,
  sessionId: number,
  search: AttendanceSearch,
): Promise<AttendanceSheet> {
  const students = await listAttendanceStudents(role, sessionId, search);
  const ids = students.map((student) => student.studentId);
  const date = fromIsoDate(search.date);
  const select = {
    studentId: true,
    status: true,
    note: true,
    updatedAt: true,
  } as const;
  const [records, classSectionStatuses, onLeave] = await Promise.all([
    ids.length === 0
      ? ([] as SavedRecord[])
      : kind === "daily"
        ? prisma.attendance.findMany({
            where: { studentId: { in: ids }, date },
            select,
          })
        : prisma.subjectAttendance.findMany({
            where: {
              studentId: { in: ids },
              subjectId: search.subjectId ?? 0,
              date,
            },
            select,
          }),
    kind === "daily"
      ? prisma.attendance.groupBy({
          by: ["status"],
          where: {
            sessionId,
            classId: search.classId,
            sectionId: search.sectionId,
            date,
          },
          _count: { _all: true },
        })
      : [],
    studentsOnLeave(prisma, ids, date),
  ]);

  const saved = new Map(records.map((record) => [record.studentId, record]));
  const rows = students.map((student): AttendanceSheetRow => {
    const record = saved.get(student.studentId);
    const isOnLeave = onLeave.has(student.studentId);
    return {
      ...student,
      status: startingStatus(record?.status ?? null, isOnLeave),
      note: record?.note ?? "",
      onLeave: isOnLeave,
    };
  });
  const latest = records.reduce(
    (max, record) => Math.max(max, record.updatedAt.getTime()),
    0,
  );
  return {
    rows,
    taken: records.length > 0,
    holiday:
      classSectionStatuses.length === 1 &&
      classSectionStatuses[0]?.status === "HOLIDAY",
    stats: { total: students.length, counts: countByStatus(records) },
    version: `${records.length}-${latest}`,
  };
}
