"use server";

// A-37/T-03 and A-38 save attendance (BR-T1-BR-T3; OQ-21: admins and
// teachers alike, any past date, never a future one in school time). The
// server lists the class-section's students again and refuses a row for
// anyone else; the class, section and session of the save are stored with
// each record. Submitting again updates the records (one per student and
// date, or student, subject and date): never a second one. Subject
// attendance never touches daily attendance (OQ-39).
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import {
  type ActionResult,
  type FieldErrors,
  fieldErrorsByPath,
} from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate, todayAtSchool } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";
import { type ListedStudent, listAttendanceStudents } from "./queries";
import { refreshAttendancePages } from "./revalidate";
import {
  ATTENDANCE_MESSAGES as M,
  type AttendanceStatus,
  isFutureDate,
} from "./rules";
import { saveDailySchema, saveSubjectSchema } from "./schemas";

type Saved = ActionResult;

/** One record to write. */
type Entry = {
  studentId: number;
  status: AttendanceStatus;
  note: string | null;
};

const FAILED: Saved = { ok: false, error: M.saveFailed };
const NO_SESSION: Saved = { ok: false, error: SESSION_MESSAGES.none };
const NOT_LISTED: Saved = { ok: false, error: M.notListed, code: "STALE" };

/** A refused form: its fields' messages, the first one as the toast. */
function invalid(fieldErrors: FieldErrors): Saved {
  const first = Object.values(fieldErrors).find(Boolean);
  return { ok: false, error: first ?? M.saveFailed, fieldErrors };
}

/** BR-T2: no attendance ahead of today at the school. */
function futureDate(date: string): Saved | null {
  return isFutureDate(date, todayAtSchool())
    ? invalid({ date: M.futureDate })
    : null;
}

/** Whether every row is one of the students the page may list. */
function allListed(
  rows: readonly { studentId: number }[],
  listed: readonly ListedStudent[],
): boolean {
  const ids = new Set(listed.map((student) => student.studentId));
  return rows.every((row) => ids.has(row.studentId));
}

/**
 * Runs the save's upserts in one transaction. Two saves of the same
 * class-section at once can both find a record missing and both create it:
 * the unique index refuses the second, which then runs again and updates.
 */
async function writeAll(
  action: string,
  write: () => Promise<unknown>,
): Promise<Saved> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await write();
      refreshAttendancePages();
      return { ok: true };
    } catch (error) {
      if (attempt === 1 && prismaCode(error) === "P2002") continue;
      logActionError(action, error);
      return FAILED;
    }
  }
}

/**
 * A-37/T-03 Submit: one record per listed student and date. Holiday saves
 * every listed student of the class-section as HOLIDAY, and only without a
 * department filter (the whole class-section has the holiday).
 */
export async function saveDailyAttendance(input: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const parsed = saveDailySchema.safeParse(input);
  if (!parsed.success) return invalid(fieldErrorsByPath(parsed.error));
  const values = parsed.data;
  const refused = futureDate(values.date);
  if (refused) return refused;
  if (values.holiday && values.departmentId !== null) {
    return invalid({ holiday: M.holidayNeedsAllDepartments });
  }
  const session = await getWorkingSession();
  if (!session) return NO_SESSION;

  const listed = await listAttendanceStudents(user.role, session.id, values);
  if (!allListed(values.rows, listed)) return NOT_LISTED;
  const entries: Entry[] = values.holiday
    ? listed.map((student) => ({
        studentId: student.studentId,
        status: "HOLIDAY",
        note: null,
      }))
    : values.rows;
  if (entries.length === 0) {
    return {
      ok: false,
      error: listed.length === 0 ? M.noStudents : M.noRows,
    };
  }

  const date = fromIsoDate(values.date);
  return writeAll("saveDailyAttendance", () =>
    prisma.$transaction(
      entries.map((entry) =>
        prisma.attendance.upsert({
          where: { studentDate: { studentId: entry.studentId, date } },
          create: {
            sessionId: session.id,
            studentId: entry.studentId,
            classId: values.classId,
            sectionId: values.sectionId,
            date,
            status: entry.status,
            note: entry.note,
            createdById: user.id,
            updatedById: user.id,
          },
          update: {
            status: entry.status,
            note: entry.note,
            classId: values.classId,
            sectionId: values.sectionId,
            updatedById: user.id,
          },
        }),
      ),
    ),
  );
}

/**
 * A-38 Submit: one record per listed student, subject and date. The
 * subject must be an active subject of the class-section's active Subject
 * Assign in the session, as the Subject select offers.
 */
export async function saveSubjectAttendance(input: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const parsed = saveSubjectSchema.safeParse(input);
  if (!parsed.success) return invalid(fieldErrorsByPath(parsed.error));
  const values = parsed.data;
  const refused = futureDate(values.date);
  if (refused) return refused;
  const session = await getWorkingSession();
  if (!session) return NO_SESSION;

  const offered = await prisma.subjectAssignItem.findFirst({
    where: {
      subjectId: values.subjectId,
      subject: { status: "ACTIVE" },
      subjectAssign: {
        sessionId: session.id,
        classId: values.classId,
        sectionId: values.sectionId,
        status: "ACTIVE",
      },
    },
    select: { id: true },
  });
  if (!offered) return invalid({ subjectId: M.subjectNotOffered });

  const listed = await listAttendanceStudents(user.role, session.id, {
    ...values,
    departmentId: null,
  });
  if (!allListed(values.rows, listed)) return NOT_LISTED;
  if (values.rows.length === 0) {
    return {
      ok: false,
      error: listed.length === 0 ? M.noStudents : M.noRows,
    };
  }

  const date = fromIsoDate(values.date);
  return writeAll("saveSubjectAttendance", () =>
    prisma.$transaction(
      values.rows.map((row) =>
        prisma.subjectAttendance.upsert({
          where: {
            studentSubjectDate: {
              studentId: row.studentId,
              subjectId: values.subjectId,
              date,
            },
          },
          create: {
            sessionId: session.id,
            studentId: row.studentId,
            classId: values.classId,
            sectionId: values.sectionId,
            subjectId: values.subjectId,
            date,
            status: row.status,
            note: row.note,
            createdById: user.id,
            updatedById: user.id,
          },
          update: {
            status: row.status,
            note: row.note,
            classId: values.classId,
            sectionId: values.sectionId,
            updatedById: user.id,
          },
        }),
      ),
    ),
  );
}
