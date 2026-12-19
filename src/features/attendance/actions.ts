"use server";

// A-37/T-03 and A-38 save attendance (BR-T1-BR-T3; OQ-21: admins and
// teachers alike, any past date, never a future one in school time). The
// server lists the class-section's students again and refuses a row for
// anyone else; the class, section and session of the save are stored with
// each record. Submitting again updates the records (one per student and
// date, or student, subject and date): never a second one. Subject
// attendance never touches daily attendance (OQ-39). Leave is saved only
// for a student on approved leave that day (BR-T5, OQ-22).
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { notOnLeave } from "@/features/leave/on-leave";
import type { Prisma } from "@/generated/prisma/client";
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
 * BR-T5, inside the save's transaction and before anything else is read:
 * the rows marked Leave whose student is not on approved leave that day
 * (the students' rows are locked first, see notOnLeave), each refused
 * under its radio; null when every Leave row may be saved.
 */
async function leaveRefused(
  tx: Prisma.TransactionClient,
  entries: readonly Entry[],
  date: Date,
): Promise<Saved | null> {
  const marked = entries.filter((entry) => entry.status === "LEAVE");
  const refused = new Set(
    await notOnLeave(
      tx,
      marked.map((entry) => entry.studentId),
      date,
    ),
  );
  if (refused.size === 0) return null;
  const fieldErrors: FieldErrors = {};
  entries.forEach((entry, i) => {
    if (refused.has(entry.studentId)) {
      fieldErrors[`rows.${i}.status`] = M.leaveNotApproved;
    }
  });
  return { ok: false, error: M.leaveNotApproved, fieldErrors };
}

/**
 * Runs the save in one transaction: the Leave check, then the upserts. Two
 * saves of the same class-section at once can both find a record missing
 * and both create it: the unique index refuses the second, which then runs
 * again and updates.
 */
async function writeAll(
  action: string,
  entries: readonly Entry[],
  date: Date,
  upsert: (tx: Prisma.TransactionClient, entry: Entry) => Promise<unknown>,
): Promise<Saved> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await prisma.$transaction(
        async (tx): Promise<Saved> => {
          const refused = await leaveRefused(tx, entries, date);
          if (refused) return refused;
          for (const entry of entries) await upsert(tx, entry);
          return { ok: true };
        },
        { timeout: 30_000 },
      );
      if (result.ok) refreshAttendancePages();
      return result;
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
  return writeAll("saveDailyAttendance", entries, date, (tx, entry) =>
    tx.attendance.upsert({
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
  return writeAll("saveSubjectAttendance", values.rows, date, (tx, row) =>
    tx.subjectAttendance.upsert({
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
  );
}
