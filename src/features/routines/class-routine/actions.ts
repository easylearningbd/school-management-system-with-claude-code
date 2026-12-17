"use server";

// A-14/A-15, T-04/T-05 Class Routine: admins and teachers alike (OQ-3,
// decided Dec 2026; teachers on every class until OQ-2). Each action checks
// the role first, validates with the form's schema, reads the working
// session (BR-G4, never from the client), applies the rules (rules.ts) to
// what it reads in its transaction, and writes there. The unique indexes
// of class_routine are the last word on a clash (BR-R2): a P2002 is looked
// at again to name the clash, or told as "This slot was just taken".
import { revalidatePath } from "next/cache";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { prismaCode, uniqueIndexOf } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole, teacherRoutineScope } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { CLASS_ROUTINE_PATH, type RoutineEditorRole } from "../entities";
import {
  CLASS_ROUTINE_MESSAGES,
  groupProblem,
  planOnePeriod,
  planPeriod,
  raceProblem,
  type PeriodGroup,
  type PeriodPlan,
  type PeriodProblem,
  type PeriodRow,
  type PlanResult,
  type RoutineFacts,
  type SavedPeriod,
} from "./rules";
import {
  routineFieldErrors,
  dayPeriodsSchema,
  periodChangeSchema,
  periodMoveSchema,
  periodSchema,
  rowField,
} from "./schemas";

const M = CLASS_ROUTINE_MESSAGES;

type Db = Prisma.TransactionClient;
type Saved = ActionResult<{ id: number }>;
type Outcome = { ok: true; id: number } | { ok: false; problem: PeriodProblem };

/** A period from the calendar's "+" (or the Add page's single row). */
export async function createPeriod(input: unknown): Promise<Saved> {
  await requireRole("admin", "teacher");
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return invalid(routineFieldErrors(parsed.error));
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const { timeScheduleId, subjectId, classRoomId, ...group } = parsed.data;
  const row: PeriodRow = { timeScheduleId, subjectId, classRoomId };
  const check = async (db: Db) =>
    planOnePeriod(group, row, await readFacts(db, session.id, group));

  try {
    const outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      const planned = await check(tx);
      if (!planned.ok) return planned;
      const period = await tx.classRoutine.create({
        data: { sessionId: session.id, ...group, ...row, ...planned.plan },
        select: { id: true },
      });
      return { ok: true, id: period.id };
    });
    if (!outcome.ok) return refused(outcome.problem);
    revalidateRoutine();
    return { ok: true, data: { id: outcome.id } };
  } catch (error) {
    return explainFailure(error, () => check(prisma), {
      action: "create class routine period",
      failed: M.saveFailed,
    });
  }
}

/** The modal's Edit: another subject (and so its teacher) or room. */
export async function updatePeriod(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const periodId = recordIdSchema.safeParse(id);
  if (!periodId.success) return { ok: false, error: M.saveFailed };
  const parsed = periodChangeSchema.safeParse(input);
  if (!parsed.success) return invalid(routineFieldErrors(parsed.error));
  const session = await getWorkingSession();
  if (!session) return gone();
  const check = async (db: Db) => {
    const saved = await findPeriod(db, periodId.data, session.id, user.role);
    if (!saved) return null;
    const row: PeriodRow = {
      timeScheduleId: saved.period.timeScheduleId,
      subjectId: parsed.data.subjectId,
      classRoomId: parsed.data.classRoomId,
    };
    const facts = await readFacts(db, session.id, saved.group);
    return planOnePeriod(saved.group, row, facts, saved.period);
  };
  return changePeriod(periodId.data, check, (plan) => ({
    subjectId: parsed.data.subjectId,
    ...plan,
  }));
}

/**
 * A card dropped on another day and slot. It keeps its subject, shift and
 * room; a room taken there is the room's clash, and an occupied slot the
 * class-section's (there is no swap).
 */
export async function movePeriod(id: unknown, input: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const periodId = recordIdSchema.safeParse(id);
  if (!periodId.success) return { ok: false, error: M.moveFailed };
  const parsed = periodMoveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? M.moveFailed,
    };
  }
  const session = await getWorkingSession();
  if (!session) return gone();
  const target = parsed.data;
  const check = async (db: Db) => {
    const saved = await findPeriod(db, periodId.data, session.id, user.role);
    if (!saved) return null;
    const group: PeriodGroup = { ...saved.group, day: target.day };
    const row: PeriodRow = {
      timeScheduleId: target.timeScheduleId,
      subjectId: saved.period.subjectId,
      classRoomId: saved.period.classRoomId,
    };
    const facts = await readFacts(db, session.id, group);
    return planOnePeriod(group, row, facts, saved.period);
  };
  return changePeriod(
    periodId.data,
    check,
    (plan) => ({ ...target, ...plan }),
    {
      action: "move class routine period",
      failed: M.moveFailed,
    },
  );
}

export async function deletePeriod(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher");
  const periodId = recordIdSchema.safeParse(id);
  if (!periodId.success) return { ok: false, error: M.deleteFailed };
  const session = await getWorkingSession();
  if (!session) return gone();
  try {
    const { count } = await prisma.classRoutine.deleteMany({
      where: {
        id: periodId.data,
        sessionId: session.id,
        ...scopeOf(user.role),
      },
    });
    if (count === 0) return gone();
    revalidateRoutine();
    return { ok: true };
  } catch (error) {
    logActionError("delete class routine period", error);
    return { ok: false, error: M.deleteFailed };
  }
}

/**
 * The Add page: one day's periods of a class-section, all in one
 * transaction, all or nothing. Each row's message goes under that row.
 */
export async function createDayPeriods(
  input: unknown,
): Promise<ActionResult<{ count: number }>> {
  await requireRole("admin", "teacher");
  const parsed = dayPeriodsSchema.safeParse(input);
  if (!parsed.success) return invalid(routineFieldErrors(parsed.error));
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const { rows, ...group } = parsed.data;
  const check = async (db: Db) =>
    planDay(group, rows, await readFacts(db, session.id, group));

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const planned = await check(tx);
      if (!planned.ok) return planned;
      const { count } = await tx.classRoutine.createMany({
        data: rows.map((row, index) => ({
          sessionId: session.id,
          ...group,
          ...row,
          ...planned.plans[index],
        })),
      });
      return { ok: true, count } as const;
    });
    if (!outcome.ok) return refusedDay(outcome);
    revalidateRoutine();
    return { ok: true, data: { count: outcome.count } };
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2002" || code === "P2003") {
      try {
        const planned = await check(prisma);
        if (!planned.ok) return refusedDay(planned);
      } catch (recheckError) {
        logActionError("save class routine day", recheckError);
        return { ok: false, error: M.saveDayFailed };
      }
      if (code === "P2002") {
        return { ok: false, error: raceProblem(uniqueIndexOf(error)).message };
      }
    }
    logActionError("save class routine day", error);
    return { ok: false, error: M.saveDayFailed };
  }
}

// ---------------------------------------------------------------- helpers

type DayPlan =
  | { ok: true; plans: PeriodPlan[] }
  | { ok: false; problem: PeriodProblem | null; rowErrors: FieldErrors };

/** Every row checked against the same facts: their times differ (schema), so they can't clash with each other. */
function planDay(
  group: PeriodGroup,
  rows: readonly PeriodRow[],
  facts: RoutineFacts,
): DayPlan {
  const problem = groupProblem(group, facts);
  if (problem) return { ok: false, problem, rowErrors: {} };
  const plans: PeriodPlan[] = [];
  const rowErrors: FieldErrors = {};
  rows.forEach((row, index) => {
    const planned = planPeriod(group, row, facts);
    if (planned.ok) plans.push(planned.plan);
    else {
      const field = planned.problem.field;
      // Every row problem has a field; the time is the row's anchor otherwise.
      const rowKey =
        field === "subjectId" ||
        field === "teacherId" ||
        field === "classRoomId"
          ? field
          : "timeScheduleId";
      rowErrors[rowField(index, rowKey)] = planned.problem.message;
    }
  });
  return Object.keys(rowErrors).length > 0
    ? { ok: false, problem: null, rowErrors }
    : { ok: true, plans };
}

function refusedDay(
  planned: Extract<DayPlan, { ok: false }>,
): ActionResult<never> {
  if (planned.problem) return refused(planned.problem);
  return { ok: false, error: M.checkFields, fieldErrors: planned.rowErrors };
}

/** The saved period and its class-section, within the working session (and the teacher scope). */
async function findPeriod(
  db: Db,
  id: number,
  sessionId: number,
  role: RoutineEditorRole,
): Promise<{ period: SavedPeriod; group: PeriodGroup } | null> {
  const found = await db.classRoutine.findFirst({
    where: { id, sessionId, ...scopeOf(role) },
    select: {
      id: true,
      classId: true,
      sectionId: true,
      shiftId: true,
      day: true,
      timeScheduleId: true,
      subjectId: true,
      classRoomId: true,
    },
  });
  if (!found) return null;
  return {
    period: {
      id: found.id,
      shiftId: found.shiftId,
      timeScheduleId: found.timeScheduleId,
      subjectId: found.subjectId,
      classRoomId: found.classRoomId,
    },
    group: {
      classId: found.classId,
      sectionId: found.sectionId,
      shiftId: found.shiftId,
      day: found.day,
    },
  };
}

/** Update and Move: check, then write the period's new values, in one transaction. */
async function changePeriod(
  id: number,
  check: (db: Db) => Promise<PlanResult | null>,
  data: (plan: PeriodPlan) => Prisma.ClassRoutineUncheckedUpdateInput,
  failure: { action: string; failed: string } = {
    action: "update class routine period",
    failed: M.saveFailed,
  },
): Promise<Saved> {
  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<Outcome | null> => {
        const planned = await check(tx);
        if (!planned) return null;
        if (!planned.ok) return planned;
        await tx.classRoutine.update({
          where: { id },
          data: data(planned.plan),
        });
        return { ok: true, id };
      },
    );
    if (outcome === null) return gone();
    if (!outcome.ok) return refused(outcome.problem);
    revalidateRoutine();
    return { ok: true, data: { id } };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone();
    return explainFailure(error, check, failure);
  }
}

/** What the database says about a save of `group`, read in one connection. */
async function readFacts(
  db: Db,
  sessionId: number,
  group: PeriodGroup,
): Promise<RoutineFacts> {
  // One query at a time: they share the transaction's connection.
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: group.classId },
    select: {
      name: true,
      status: true,
      classSetup: {
        select: {
          status: true,
          sections: {
            where: { sectionId: group.sectionId },
            select: { sectionId: true },
          },
        },
      },
    },
  });
  const section = await db.section.findUnique({
    where: { id: group.sectionId },
    select: { name: true, status: true },
  });
  const shift =
    group.shiftId === null
      ? null
      : await db.shift.findUnique({
          where: { id: group.shiftId },
          select: { status: true },
        });
  const assign = await db.subjectAssign.findUnique({
    where: {
      sessionId_classId_sectionId: {
        sessionId,
        classId: group.classId,
        sectionId: group.sectionId,
      },
    },
    select: {
      status: true,
      items: {
        select: {
          subjectId: true,
          teacherId: true,
          subject: { select: { name: true, status: true } },
          teacher: {
            select: { name: true, staff: { select: { status: true } } },
          },
        },
      },
    },
  });
  const slots = await db.timeSchedule.findMany({
    select: {
      id: true,
      type: true,
      status: true,
      startTime: true,
      endTime: true,
    },
  });
  const rooms = await db.classRoom.findMany({
    select: { id: true, roomNo: true, status: true },
  });
  const dayPeriods = await db.classRoutine.findMany({
    where: { sessionId, day: group.day },
    select: {
      id: true,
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
    },
  });
  const setup = schoolClass?.classSetup;
  return {
    className: schoolClass?.name ?? null,
    sectionName: section?.name ?? null,
    classOpen: schoolClass?.status === "ACTIVE" && setup?.status === "ACTIVE",
    sectionOpen:
      section?.status === "ACTIVE" && (setup?.sections.length ?? 0) > 0,
    shiftStatus: shift?.status ?? null,
    assign: assign
      ? {
          status: assign.status,
          items: assign.items.map((item) => ({
            subjectId: item.subjectId,
            subjectName: item.subject.name,
            subjectStatus: item.subject.status,
            teacherId: item.teacherId,
            teacherName: item.teacher.name,
            staffStatus: item.teacher.staff?.status ?? null,
          })),
        }
      : null,
    slots,
    rooms,
    dayPeriods: dayPeriods.map((period) => ({
      id: period.id,
      classId: period.classId,
      sectionId: period.sectionId,
      timeScheduleId: period.timeScheduleId,
      teacherId: period.teacherId,
      classRoomId: period.classRoomId,
      className: period.class.name,
      sectionName: period.section.name,
      subjectName: period.subject.name,
      teacherName: period.teacher.name,
      roomNo: period.classRoom.roomNo,
    })),
  };
}

/** Teachers work through their scope (OQ-2): every class for now. */
function scopeOf(role: RoutineEditorRole): Prisma.ClassRoutineWhereInput {
  return role === "teacher" ? teacherRoutineScope() : {};
}

function invalid(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: M.checkFields, fieldErrors };
}

/** The problem's message, under its field when it has one. */
function refused(problem: PeriodProblem): ActionResult<never> {
  return {
    ok: false,
    error: problem.message,
    ...(problem.field
      ? { fieldErrors: { [problem.field]: problem.message } }
      : {}),
  };
}

/** The period was deleted meanwhile (another tab, another user). */
function gone(): ActionResult<never> {
  revalidateRoutine();
  return { ok: false, error: M.periodGone, code: "NOT_FOUND" };
}

/**
 * The database refused the write. A unique index (P2002) or a foreign key
 * (P2003, a choice deleted meanwhile) changed between the check and the
 * write: look again to name it. A P2002 nothing explains any more is a
 * race on that index. Anything else is logged and told plainly.
 */
async function explainFailure(
  error: unknown,
  check: (db: Db) => Promise<PlanResult | null>,
  { action, failed }: { action: string; failed: string },
): Promise<ActionResult<never>> {
  const code = prismaCode(error);
  if (code === "P2002" || code === "P2003") {
    try {
      const planned = await check(prisma);
      if (planned === null) return gone();
      if (!planned.ok) return refused(planned.problem);
    } catch (recheckError) {
      logActionError(action, recheckError);
      return { ok: false, error: failed };
    }
    if (code === "P2002") return refused(raceProblem(uniqueIndexOf(error)));
  }
  logActionError(action, error);
  return { ok: false, error: failed };
}

/** Every page that shows the routine: both calendars and their Add pages, and the student's. */
function revalidateRoutine(): void {
  revalidatePath(CLASS_ROUTINE_PATH.admin, "layout");
  revalidatePath(CLASS_ROUTINE_PATH.teacher, "layout");
  revalidatePath(CLASS_ROUTINE_PATH.student);
}
