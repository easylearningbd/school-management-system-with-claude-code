"use server";

// A-16/A-17, T-06/T-07 Exam Routine: admins and teachers alike (OQ-3; every
// class until OQ-2). Each action checks the role first, validates with the
// form's schema, reads the working session (BR-G4, never from the client),
// applies the rules (rules.ts) to what it reads in its transaction and
// writes there. A paper's copies of its routine's session, class, section,
// exam type and date are always written from the routine, here. The unique
// indexes are the last word on a clash (BR-R4): a P2002 is checked again to
// name the clash, or told as "This time was just taken".
import { revalidatePath } from "next/cache";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { prismaCode, uniqueIndexOf } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate, toIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { routineFieldErrors } from "../class-routine/schemas";
import { EXAM_ROUTINE_PATH, type RoutineEditorRole } from "../entities";
import { examSheet, scopeOf, type ExamSheet } from "./queries";
import {
  EXAM_ROUTINE_MESSAGES,
  examRaceProblem,
  planExamDay,
  type ExamFacts,
  type ExamGroup,
  type ExamPlan,
  type ExamProblem,
  type ExamRow,
  type OtherPaper,
} from "./rules";
import { examKeySchema, examRoutineSchema } from "./schemas";

const M = EXAM_ROUTINE_MESSAGES;

type Db = Prisma.TransactionClient;
type Saved = ActionResult<{ id: number }>;
type Refusal = Extract<ExamPlan, { ok: false }>;
/** The routine being edited, as the checks need it. */
type SavedRoutine = {
  id: number;
  examTypeId: number;
  classRoomIds: number[];
};

/** A new exam day of a class-section with its papers, all or nothing. */
export async function createExamRoutine(input: unknown): Promise<Saved> {
  await requireRole("admin", "teacher");
  const parsed = examRoutineSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const { rows, ...group } = parsed.data;
  const check = async (db: Db) =>
    planExamDay(group, rows, await readFacts(db, session.id, group, null));

  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<Refusal | { ok: true; id: number }> => {
        const planned = await check(tx);
        if (!planned.ok) return planned;
        const routine = await tx.examRoutine.create({
          data: {
            sessionId: session.id,
            ...routineData(group),
            papers: {
              createMany: { data: papersData(session.id, group, rows) },
            },
          },
          select: { id: true },
        });
        return { ok: true, id: routine.id };
      },
    );
    if (!outcome.ok) return refused(outcome);
    revalidateExamRoutine();
    return { ok: true, data: { id: outcome.id } };
  } catch (error) {
    return explainFailure(error, check, "create exam routine");
  }
}

/**
 * The Edit page: the routine's class, section, type and date may change,
 * and its papers are replaced, in one transaction. The papers' copies are
 * rewritten from the routine's new values.
 */
export async function updateExamRoutine(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const routineId = recordIdSchema.safeParse(id);
  if (!routineId.success) return gone();
  const parsed = examRoutineSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const session = await getWorkingSession();
  if (!session) return gone();
  const { rows, ...group } = parsed.data;
  const check = async (db: Db): Promise<ExamPlan | null> => {
    const saved = await findSaved(db, routineId.data, session.id, user.role);
    if (!saved) return null;
    return planExamDay(
      group,
      rows,
      await readFacts(db, session.id, group, saved),
    );
  };

  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<Refusal | { ok: true } | null> => {
        const planned = await check(tx);
        if (!planned?.ok) return planned;
        // The old papers go first, so the new ones can't clash with them.
        await tx.examRoutinePaper.deleteMany({
          where: { examRoutineId: routineId.data },
        });
        await tx.examRoutine.update({
          where: { id: routineId.data },
          data: {
            ...routineData(group),
            papers: {
              createMany: { data: papersData(session.id, group, rows) },
            },
          },
        });
        return { ok: true };
      },
    );
    if (outcome === null) return gone();
    if (!outcome.ok) return refused(outcome);
    revalidateExamRoutine();
    return { ok: true, data: { id: routineId.data } };
  } catch (error) {
    return explainFailure(error, check, "update exam routine");
  }
}

/** One exam day and its papers, in one transaction. */
export async function deleteExamRoutine(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher");
  const routineId = recordIdSchema.safeParse(id);
  if (!routineId.success) return { ok: false, error: M.deleteFailed };
  const session = await getWorkingSession();
  if (!session) return gone();
  try {
    const deleted = await prisma.$transaction(async (tx) => {
      const routine = await tx.examRoutine.findFirst({
        where: {
          id: routineId.data,
          sessionId: session.id,
          ...scopeOf(user.role),
        },
        select: { id: true },
      });
      if (!routine) return false;
      await tx.examRoutinePaper.deleteMany({
        where: { examRoutineId: routine.id },
      });
      await tx.examRoutine.delete({ where: { id: routine.id } });
      return true;
    });
    if (!deleted) return gone();
    revalidateExamRoutine();
    return { ok: true };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone();
    logActionError("delete exam routine", error);
    return { ok: false, error: M.deleteFailed };
  }
}

/**
 * Every paper of one exam (a class-section and exam type) in the working
 * session, for the View modal and the PDF.
 */
export async function getExamSheet(
  input: unknown,
): Promise<ActionResult<ExamSheet>> {
  const { user } = await requireRole("admin", "teacher");
  const parsed = examKeySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.loadFailed };
  const session = await getWorkingSession();
  if (!session) return gone();
  try {
    const sheet = await examSheet(session.id, parsed.data, scopeOf(user.role));
    return sheet ? { ok: true, data: sheet } : gone();
  } catch (error) {
    logActionError("read exam routine", error);
    return { ok: false, error: M.loadFailed };
  }
}

// ---------------------------------------------------------------- helpers

function routineData(group: ExamGroup) {
  return {
    classId: group.classId,
    sectionId: group.sectionId,
    examTypeId: group.examTypeId,
    examDate: fromIsoDate(group.examDate),
  };
}

/** The papers of a routine, each with the copies the unique indexes need. */
function papersData(
  sessionId: number,
  group: ExamGroup,
  rows: readonly ExamRow[],
) {
  return rows.map((row) => ({
    subjectId: row.subjectId,
    timeScheduleId: row.timeScheduleId,
    classRoomId: row.classRoomId,
    sessionId,
    ...routineData(group),
  }));
}

/** The routine `id` in the working session (and the teacher scope), or null. */
async function findSaved(
  db: Db,
  id: number,
  sessionId: number,
  role: RoutineEditorRole,
): Promise<SavedRoutine | null> {
  const routine = await db.examRoutine.findFirst({
    where: { id, sessionId, ...scopeOf(role) },
    select: {
      id: true,
      examTypeId: true,
      papers: { select: { classRoomId: true } },
    },
  });
  if (!routine) return null;
  return {
    id: routine.id,
    examTypeId: routine.examTypeId,
    classRoomIds: routine.papers.map((paper) => paper.classRoomId),
  };
}

const OTHER_PAPER_SELECT = {
  classId: true,
  sectionId: true,
  timeScheduleId: true,
  classRoomId: true,
  subjectId: true,
  examDate: true,
  subject: { select: { name: true } },
  classRoom: { select: { roomNo: true } },
  examRoutine: {
    select: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      examType: { select: { name: true } },
    },
  },
} as const;

function toOtherPaper(
  paper: Prisma.ExamRoutinePaperGetPayload<{
    select: typeof OTHER_PAPER_SELECT;
  }>,
): OtherPaper {
  return {
    classId: paper.classId,
    sectionId: paper.sectionId,
    timeScheduleId: paper.timeScheduleId,
    classRoomId: paper.classRoomId,
    subjectId: paper.subjectId,
    examDate: toIsoDate(paper.examDate),
    className: paper.examRoutine.class.name,
    sectionName: paper.examRoutine.section.name,
    examTypeName: paper.examRoutine.examType.name,
    subjectName: paper.subject.name,
    roomNo: paper.classRoom.roomNo,
  };
}

/** What the database says about a save of `group`, read in one connection. */
async function readFacts(
  db: Db,
  sessionId: number,
  group: ExamGroup,
  saved: SavedRoutine | null,
): Promise<ExamFacts> {
  const date = fromIsoDate(group.examDate);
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
  const examType = await db.examType.findUnique({
    where: { id: group.examTypeId },
    select: { id: true, name: true, status: true },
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
          subject: { select: { name: true, status: true } },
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
  // The edited routine's own papers are replaced, so they don't count.
  const others = saved ? { examRoutineId: { not: saved.id } } : {};
  const sameDay = await db.examRoutine.findFirst({
    where: {
      sessionId,
      ...routineData(group),
      ...(saved ? { id: { not: saved.id } } : {}),
    },
    select: { id: true },
  });
  const examPapers = await db.examRoutinePaper.findMany({
    where: {
      sessionId,
      classId: group.classId,
      sectionId: group.sectionId,
      examTypeId: group.examTypeId,
      ...others,
    },
    select: OTHER_PAPER_SELECT,
  });
  const datePapers = await db.examRoutinePaper.findMany({
    where: { examDate: date, ...others },
    select: OTHER_PAPER_SELECT,
  });
  const setup = schoolClass?.classSetup;
  return {
    className: schoolClass?.name ?? null,
    sectionName: section?.name ?? null,
    classOpen: schoolClass?.status === "ACTIVE" && setup?.status === "ACTIVE",
    sectionOpen:
      section?.status === "ACTIVE" && (setup?.sections.length ?? 0) > 0,
    examType,
    assign: assign
      ? {
          status: assign.status,
          items: assign.items.map((item) => ({
            subjectId: item.subjectId,
            subjectName: item.subject.name,
            subjectStatus: item.subject.status,
          })),
        }
      : null,
    slots,
    rooms,
    saved: saved
      ? { examTypeId: saved.examTypeId, classRoomIds: saved.classRoomIds }
      : null,
    sameDayTaken: sameDay !== null,
    examPapers: examPapers.map(toOtherPaper),
    datePapers: datePapers.map(toOtherPaper),
  };
}

function invalid(
  error: Parameters<typeof routineFieldErrors>[0],
): ActionResult<never> {
  return {
    ok: false,
    error: M.checkFields,
    fieldErrors: routineFieldErrors(error),
  };
}

/** A problem's message, under its field when it has one. */
function problemResult(problem: ExamProblem): ActionResult<never> {
  return {
    ok: false,
    error: problem.message,
    ...(problem.field
      ? { fieldErrors: { [problem.field]: problem.message } }
      : {}),
  };
}

/** The checks' answer: the routine's problem, or each row's messages. */
function refused(plan: Refusal): ActionResult<never> {
  if (plan.problem) return problemResult(plan.problem);
  return { ok: false, error: M.checkFields, fieldErrors: plan.rowErrors };
}

/** The routine was deleted meanwhile (another tab, another user). */
function gone(): ActionResult<never> {
  revalidateExamRoutine();
  return { ok: false, error: M.routineGone, code: "NOT_FOUND" };
}

/**
 * The database refused the write. A unique index (P2002) or a foreign key
 * (P2003, a choice deleted meanwhile) changed between the check and the
 * write: look again to name it. A P2002 nothing explains any more is a race
 * on that index. Anything else is logged and told plainly.
 */
async function explainFailure(
  error: unknown,
  check: (db: Db) => Promise<ExamPlan | null>,
  action: string,
): Promise<ActionResult<never>> {
  const code = prismaCode(error);
  if (code === "P2025") return gone();
  if (code === "P2002" || code === "P2003") {
    try {
      const planned = await check(prisma);
      if (planned === null) return gone();
      if (!planned.ok) return refused(planned);
    } catch (recheckError) {
      logActionError(action, recheckError);
      return { ok: false, error: M.saveFailed };
    }
    if (code === "P2002") {
      return problemResult(examRaceProblem(uniqueIndexOf(error)));
    }
  }
  logActionError(action, error);
  return { ok: false, error: M.saveFailed };
}

/** Every page that shows exam routines: both lists with their forms, and the student's. */
function revalidateExamRoutine(): void {
  revalidatePath(EXAM_ROUTINE_PATH.admin, "layout");
  revalidatePath(EXAM_ROUTINE_PATH.teacher, "layout");
  revalidatePath(EXAM_ROUTINE_PATH.student);
}
