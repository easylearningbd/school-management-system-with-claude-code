"use server";

// A-09/A-10 Subject Assign: admin only (PRD §2.2). Each action checks the
// role first, validates with the form's schema, reads the working session
// (BR-G4), applies the rules (rules.ts) and writes in one transaction. The
// class routine follows the assign (BR-R1, OQ-18): a subject with periods
// can't leave it, and a new teacher takes over the subject's periods. A
// subject with exam papers (BR-R4), exam assigns, homework or subject
// attendance (BR-G3) can't leave it either.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { subjectAttendanceOf } from "@/features/attendance/in-use";
import { subjectAttendanceLeftBehind } from "@/features/attendance/rules";
import { examAssignsOf } from "@/features/examination/exam-assign/in-use";
import { assignsLeftBehind } from "@/features/examination/exam-assign/rules";
import { homeworkSubjectsOf } from "@/features/homework/homework/in-use";
import { homeworkLeftBehind } from "@/features/homework/rules";
import { CLASS_ROUTINE_PATH } from "@/features/routines/entities";
import { examPapersOf } from "@/features/routines/exam-routine/in-use";
import { papersLeftBehind } from "@/features/routines/exam-routine/rules";
import {
  CLASH_INDEX,
  CLASS_ROUTINE_MESSAGES,
  classSectionName,
  periodsLeftBehind,
  teacherMoveClash,
  teacherMoves,
  type AssignedPeriod,
  type AssignedTeacher,
  type TeacherPeriod,
} from "@/features/routines/class-routine/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { deleteRecord, gone, prismaCode, uniqueIndexOf } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { ACADEMIC_PATH, SUBJECT_ASSIGN_NOUNS } from "../entities";
import {
  diffItems,
  rowField,
  subjectAssignErrors,
  type SubjectAssignEditing,
  type SubjectAssignFacts,
} from "./rules";
import {
  subjectAssignFieldErrors,
  subjectAssignSchema,
  type SubjectAssignValues,
} from "./schemas";

const m = recordMessages(SUBJECT_ASSIGN_NOUNS);
const PATH = ACADEMIC_PATH.subjectAssign;

type Saved = ActionResult<{ id: number }>;
type Db = Prisma.TransactionClient;
type Pair = { classId: number; sectionId: number };

export async function createSubjectAssign(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = subjectAssignSchema.safeParse(input);
  if (!parsed.success) return refused(subjectAssignFieldErrors(parsed.error));
  const values = parsed.data;
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const errors = subjectAssignErrors(
        values,
        await readFacts(tx, values, session.id),
      );
      if (errors) return { kind: "refused", errors } as const;
      const assign = await tx.subjectAssign.create({
        data: {
          sessionId: session.id,
          classId: values.classId,
          sectionId: values.sectionId,
          status: values.status,
          // createMany keeps the form's order in the ids: the popup lists
          // the rows in the order they were added.
          items: { createMany: { data: values.rows } },
        },
        select: { id: true },
      });
      return { kind: "created", id: assign.id } as const;
    });
    if (outcome.kind === "refused") return refused(outcome.errors);
    revalidatePath(PATH);
    return { ok: true, data: { id: outcome.id } };
  } catch (error) {
    return explainFailure(error, values, session.id, "create subject assign");
  }
}

export async function updateSubjectAssign(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const assignId = recordIdSchema.safeParse(id);
  if (!assignId.success) return { ok: false, error: m.saveFailed };
  const parsed = subjectAssignSchema.safeParse(input);
  if (!parsed.success) return refused(subjectAssignFieldErrors(parsed.error));
  const values = parsed.data;
  const session = await getWorkingSession();
  if (!session) return gone(m, PATH);

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const checked = await checkEdit(tx, values, session.id, assignId.data);
      if (checked === "gone") return "gone" as const;
      if (checked.errors) return { errors: checked.errors };
      const routine = await routineCheck(tx, session.id, checked.saved, values);
      if ("refusal" in routine) return routine;
      const examLeft = await examPapersLeft(
        tx,
        session.id,
        checked.saved,
        values,
      );
      if (examLeft) return { refusal: refusedBy(examLeft) };
      const assignsLeft = await examAssignsLeft(
        tx,
        session.id,
        checked.saved,
        values,
      );
      if (assignsLeft) return { refusal: refusedBy(assignsLeft) };
      const homeworkLeft = await homeworkLeftOf(
        tx,
        session.id,
        checked.saved,
        values,
      );
      if (homeworkLeft) return { refusal: refusedBy(homeworkLeft) };
      const attendanceLeft = await subjectAttendanceLeft(
        tx,
        session.id,
        checked.saved,
        values,
      );
      if (attendanceLeft) return { refusal: refusedBy(attendanceLeft) };

      await tx.subjectAssign.update({
        where: { id: assignId.data },
        data: {
          classId: values.classId,
          sectionId: values.sectionId,
          status: values.status,
        },
      });
      // Rows are matched by subject, so a row that stays keeps its id.
      const changes = diffItems(checked.items, values.rows);
      if (changes.remove.length > 0) {
        await tx.subjectAssignItem.deleteMany({
          where: { subjectAssignId: assignId.data, id: { in: changes.remove } },
        });
      }
      for (const row of changes.retarget) {
        await tx.subjectAssignItem.update({
          where: { id: row.id },
          data: { teacherId: row.teacherId },
        });
      }
      if (changes.create.length > 0) {
        await tx.subjectAssignItem.createMany({
          data: changes.create.map((row) => ({
            subjectAssignId: assignId.data,
            ...row,
          })),
        });
      }
      // OQ-18: the periods go with the subject's new teacher. The teacher's
      // unique index refuses a clash a check missed (P2002).
      for (const move of routine.moves) {
        await tx.classRoutine.updateMany({
          where: {
            sessionId: session.id,
            classId: checked.saved.classId,
            sectionId: checked.saved.sectionId,
            subjectId: move.subjectId,
          },
          data: { teacherId: move.teacherId },
        });
      }
      return "saved" as const;
    });
    if (outcome === "gone") return gone(m, PATH);
    if (outcome === "saved") {
      revalidatePath(PATH);
      revalidateRoutine();
      return { ok: true, data: { id: assignId.data } };
    }
    if ("refusal" in outcome) return outcome.refusal;
    return refused(outcome.errors);
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    return explainFailure(
      error,
      values,
      session.id,
      "update subject assign",
      assignId.data,
    );
  }
}

// A real delete of the working session's assign: its rows go with it
// (onDelete: Cascade); the class, section, subjects and teachers stay. An
// assign whose class-section has periods in the session's class routine,
// papers in its exam routine, exam assigns, homework or subject attendance
// can't be deleted (BR-G3): no foreign key points from class_routine,
// exam_routine_paper, exam_assign, homework or subject_attendance to the
// assign, so this check is the guard.
export async function deleteSubjectAssign(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const session = await getWorkingSession();
  const assignId = recordIdSchema.safeParse(id);
  if (assignId.success && session) {
    try {
      const left = await periodsOfDeleted(assignId.data, session.id);
      if (left) return { ok: false, error: left, code: "IN_USE" };
    } catch (error) {
      logActionError("delete subject assign", error);
      return { ok: false, error: m.deleteFailed };
    }
  }
  return deleteRecord(
    {
      nouns: SUBJECT_ASSIGN_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.subjectAssign.deleteMany({
          // No session: nothing of it can be deleted.
          where: { id: { in: ids }, sessionId: session?.id ?? -1 },
        }),
    },
    id,
  );
}

/**
 * The subject the delete would leave periods, exam papers, exam assigns,
 * homework or subject attendance of, as the message says it.
 */
async function periodsOfDeleted(
  assignId: number,
  sessionId: number,
): Promise<string | null> {
  const assign = await prisma.subjectAssign.findFirst({
    where: { id: assignId, sessionId },
    select: { classId: true, sectionId: true },
  });
  if (!assign) return null;
  const { periods, classSection } = await routineOf(prisma, sessionId, assign);
  return (
    periodsLeftBehind(periods, [], classSection) ??
    (await examPapersLeft(prisma, sessionId, assign, null)) ??
    (await examAssignsLeft(prisma, sessionId, assign, null)) ??
    (await homeworkLeftOf(prisma, sessionId, assign, null)) ??
    (await subjectAttendanceLeft(prisma, sessionId, assign, null))
  );
}

/**
 * The exam routine's say in an edit or delete (BR-R4, BR-G3): a subject with
 * exam papers of the class-section in the session may not leave the assign
 * (every subject does when it moves to another class-section, or on a
 * delete, `values` null).
 */
async function examPapersLeft(
  db: Db,
  sessionId: number,
  saved: Pair,
  values: SubjectAssignValues | null,
): Promise<string | null> {
  const { papers, classSection } = await examPapersOf(db, sessionId, saved);
  if (papers.length === 0) return null;
  const samePair =
    values !== null &&
    values.classId === saved.classId &&
    values.sectionId === saved.sectionId;
  const kept = samePair ? values.rows.map((row) => row.subjectId) : [];
  return papersLeftBehind(papers, kept, classSection);
}

/**
 * Exam Assign's say in an edit or delete (BR-G3): a subject with exam
 * assigns of the class-section in the session may not leave the assign
 * (every subject does when it moves to another class-section, or on a
 * delete, `values` null).
 */
async function examAssignsLeft(
  db: Db,
  sessionId: number,
  saved: Pair,
  values: SubjectAssignValues | null,
): Promise<string | null> {
  const { subjects, classSection } = await examAssignsOf(db, sessionId, saved);
  if (subjects.length === 0) return null;
  const samePair =
    values !== null &&
    values.classId === saved.classId &&
    values.sectionId === saved.sectionId;
  const kept = samePair ? values.rows.map((row) => row.subjectId) : [];
  return assignsLeftBehind(subjects, kept, classSection);
}

/**
 * Homework's say in an edit or delete (BR-G3): a subject with homework of
 * the class-section in the session may not leave the assign (every subject
 * does when it moves to another class-section, or on a delete, `values`
 * null).
 */
async function homeworkLeftOf(
  db: Db,
  sessionId: number,
  saved: Pair,
  values: SubjectAssignValues | null,
): Promise<string | null> {
  const { subjects, classSection } = await homeworkSubjectsOf(
    db,
    sessionId,
    saved,
  );
  if (subjects.length === 0) return null;
  const samePair =
    values !== null &&
    values.classId === saved.classId &&
    values.sectionId === saved.sectionId;
  const kept = samePair ? values.rows.map((row) => row.subjectId) : [];
  return homeworkLeftBehind(subjects, kept, classSection);
}

/**
 * Subject attendance's say in an edit or delete (BR-G3): a subject with
 * subject attendance of the class-section in the session may not leave the
 * assign (every subject does when it moves to another class-section, or on
 * a delete, `values` null).
 */
async function subjectAttendanceLeft(
  db: Db,
  sessionId: number,
  saved: Pair,
  values: SubjectAssignValues | null,
): Promise<string | null> {
  const { subjects, classSection } = await subjectAttendanceOf(
    db,
    sessionId,
    saved,
  );
  if (subjects.length === 0) return null;
  const samePair =
    values !== null &&
    values.classId === saved.classId &&
    values.sectionId === saved.sectionId;
  const kept = samePair ? values.rows.map((row) => row.subjectId) : [];
  return subjectAttendanceLeftBehind(subjects, kept, classSection);
}

/** A refusal of the whole form, told as a toast. */
function refusedBy(message: string): ActionResult<never> {
  return { ok: false, error: message };
}

/**
 * The class routine's say in an edit (BR-R1, BR-R2, OQ-18): refused when a
 * subject with periods leaves the assign (every subject does when the assign
 * moves to another class-section), or when a subject's new teacher already
 * has a class at one of its periods. Otherwise the teachers its periods must
 * move to.
 */
async function routineCheck(
  db: Db,
  sessionId: number,
  saved: Pair,
  values: SubjectAssignValues,
): Promise<{ refusal: ActionResult<never> } | { moves: AssignedTeacher[] }> {
  const { periods, classSection } = await routineOf(db, sessionId, saved);
  if (periods.length === 0) return { moves: [] };
  const samePair =
    values.classId === saved.classId && values.sectionId === saved.sectionId;
  const kept = samePair ? values.rows.map((row) => row.subjectId) : [];
  const left = periodsLeftBehind(periods, kept, classSection);
  if (left) return { refusal: { ok: false, error: left } };

  const moves = teacherMoves(periods, values.rows);
  if (moves.length === 0) return { moves };
  const busy = await busyPeriods(db, sessionId, moves);
  const clash = teacherMoveClash(periods, moves, busy);
  if (!clash) return { moves };
  const index = values.rows.findIndex(
    (row) => row.subjectId === clash.subjectId,
  );
  return {
    refusal: refused({ [rowField(index, "teacherId")]: clash.message }),
  };
}

/** The class-section's periods in the session, and its name for messages. */
async function routineOf(
  db: Db,
  sessionId: number,
  pair: Pair,
): Promise<{ periods: AssignedPeriod[]; classSection: string }> {
  const rows = await db.classRoutine.findMany({
    where: { sessionId, classId: pair.classId, sectionId: pair.sectionId },
    orderBy: [{ day: "asc" }, { timeSchedule: { startTime: "asc" } }],
    select: {
      day: true,
      timeScheduleId: true,
      subjectId: true,
      teacherId: true,
      subject: { select: { name: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  });
  const [first] = rows;
  return {
    periods: rows.map((row) => ({
      day: row.day,
      timeScheduleId: row.timeScheduleId,
      subjectId: row.subjectId,
      subjectName: row.subject.name,
      teacherId: row.teacherId,
    })),
    classSection: first
      ? classSectionName(first.class.name, first.section.name)
      : "",
  };
}

/** The session's periods of the teachers the periods would move to. */
async function busyPeriods(
  db: Db,
  sessionId: number,
  moves: readonly AssignedTeacher[],
): Promise<TeacherPeriod[]> {
  const rows = await db.classRoutine.findMany({
    where: {
      sessionId,
      teacherId: { in: moves.map((move) => move.teacherId) },
    },
    select: {
      id: true,
      day: true,
      classId: true,
      sectionId: true,
      timeScheduleId: true,
      teacherId: true,
      classRoomId: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      subject: { select: { name: true } },
      teacher: { select: { name: true } },
      classRoom: { select: { roomNo: true } },
      timeSchedule: { select: { startTime: true, endTime: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    day: row.day,
    classId: row.classId,
    sectionId: row.sectionId,
    timeScheduleId: row.timeScheduleId,
    teacherId: row.teacherId,
    classRoomId: row.classRoomId,
    className: row.class.name,
    sectionName: row.section.name,
    subjectName: row.subject.name,
    teacherName: row.teacher.name,
    roomNo: row.classRoom.roomNo,
    slot: row.timeSchedule,
  }));
}

/** The routine pages show the periods' teachers. */
function revalidateRoutine(): void {
  for (const path of Object.values(CLASS_ROUTINE_PATH)) {
    revalidatePath(path, "layout");
  }
}

/**
 * The checks of an edit, which may keep what the assign already uses: reads
 * the assign as saved first ("gone" when the session has no such assign).
 */
async function checkEdit(
  db: Db,
  values: SubjectAssignValues,
  sessionId: number,
  assignId: number,
): Promise<
  | {
      errors: FieldErrors | null;
      saved: Pair;
      items: { id: number; subjectId: number; teacherId: string }[];
    }
  | "gone"
> {
  const saved = await db.subjectAssign.findFirst({
    where: { id: assignId, sessionId },
    select: {
      classId: true,
      sectionId: true,
      items: { select: { id: true, subjectId: true, teacherId: true } },
    },
  });
  if (!saved) return "gone";
  const editing: SubjectAssignEditing = {
    assignId,
    classId: saved.classId,
    sectionId: saved.sectionId,
    subjectIds: saved.items.map((item) => item.subjectId),
    teacherIds: saved.items.map((item) => item.teacherId),
  };
  const facts = await readFacts(db, values, sessionId);
  return {
    errors: subjectAssignErrors(values, facts, editing),
    saved: { classId: saved.classId, sectionId: saved.sectionId },
    items: saved.items,
  };
}

/** What the database says about the chosen class, section, subjects and teachers. */
async function readFacts(
  db: Db,
  values: SubjectAssignValues,
  sessionId: number,
): Promise<SubjectAssignFacts> {
  // One query at a time: they share the transaction's connection.
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: values.classId },
    select: { status: true, classSetup: { select: { status: true } } },
  });
  const section = await db.section.findUnique({
    where: { id: values.sectionId },
    select: { status: true },
  });
  const link = await db.classSetupSection.findFirst({
    where: {
      sectionId: values.sectionId,
      classSetup: { classId: values.classId },
    },
    select: { sectionId: true },
  });
  const assign = await db.subjectAssign.findUnique({
    where: {
      sessionId_classId_sectionId: {
        sessionId,
        classId: values.classId,
        sectionId: values.sectionId,
      },
    },
    select: { id: true },
  });
  const subjects = await db.subject.findMany({
    where: { id: { in: values.rows.map((row) => row.subjectId) } },
    select: { id: true, status: true },
  });
  const users = await db.user.findMany({
    where: { id: { in: values.rows.map((row) => row.teacherId) } },
    select: { id: true, role: true, staff: { select: { status: true } } },
  });
  const teachers = users.map((user) => ({
    id: user.id,
    role: user.role,
    staffStatus: user.staff?.status ?? null,
  }));
  return {
    classStatus: schoolClass?.status ?? null,
    setupStatus: schoolClass?.classSetup?.status ?? null,
    sectionStatus: section?.status ?? null,
    sectionLinked: link !== null,
    assignIdOfPair: assign?.id ?? null,
    subjects,
    teachers,
  };
}

function refused(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/**
 * The database refused the write: the class-section got an assign meanwhile
 * (P2002), a choice was deleted meanwhile (P2003), or a moved period's new
 * teacher got a class at its time (P2002 on the routine's teacher index),
 * between the checks and the write. Check again to say which; anything else
 * is logged and shown as a plain message.
 */
async function explainFailure(
  error: unknown,
  values: SubjectAssignValues,
  sessionId: number,
  action: string,
  assignId?: number,
): Promise<ActionResult<never>> {
  const code = prismaCode(error);
  if (code === "P2002" || code === "P2003") {
    try {
      if (assignId === undefined) {
        const errors = subjectAssignErrors(
          values,
          await readFacts(prisma, values, sessionId),
        );
        if (errors) return refused(errors);
      } else {
        const checked = await checkEdit(prisma, values, sessionId, assignId);
        if (checked === "gone") return gone(m, PATH);
        if (checked.errors) return refused(checked.errors);
        const routine = await routineCheck(
          prisma,
          sessionId,
          checked.saved,
          values,
        );
        if ("refusal" in routine) return routine.refusal;
        if (uniqueIndexOf(error) === CLASH_INDEX.teacher) {
          return { ok: false, error: CLASS_ROUTINE_MESSAGES.slotTaken };
        }
      }
    } catch (recheckError) {
      logActionError(action, recheckError);
      return { ok: false, error: m.saveFailed };
    }
  }
  logActionError(action, error);
  return { ok: false, error: m.saveFailed };
}
