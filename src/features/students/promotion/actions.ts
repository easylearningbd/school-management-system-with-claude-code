"use server";

// A-34 Promote Students (BR-P9): admin only (PRD §2.2). One transaction for
// the whole request: every ticked student is promoted, or none.
//   SAME moves each student's enrollment in the working session to the new
//   class, section and roll now; NEXT adds their enrollment in the next
//   session (created here, Active and never current, when it has no row
//   yet) and leaves the working session's as it is. The shift is copied.
//   One student_promotion row per student keeps where they were and where
//   they went, with the Final Exam's result read again here (never the
//   browser's). Attendance, marks, homework, leave and fees are not touched.
//
// Locks: the transaction starts with locking reads, the students' rows and
// then their working-session enrollments, each in id order (as leave and
// attendance saves lock students first), so two promotions of the same
// students wait for each other and the second sees what the first did.
// Nothing is read before the locks: in REPEATABLE READ the first plain read
// fixes what the transaction sees. A roll, an enrollment or the next
// session that two admins take at the same moment is refused by a unique
// index (P2002), or one of the two is rolled back as a deadlock (P2034: both
// add the next session while holding their enrollments' locks): the whole
// request then runs once more, and its checks say what changed.
import { revalidatePath } from "next/cache";
import type { WorkingSession } from "@/features/academic-session/rules";
import { lockStudents } from "@/features/leave/save";
import { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  STUDENT_NOUNS,
  STUDENTS_PATH,
  TEACHER_STUDENTS_PATH,
} from "../entities";
import { pairLabels, promotionResults } from "./queries";
import {
  type ClassSectionPair,
  nextSessionName,
  PROMOTE_MESSAGES as M,
  rollField,
  sessionInactive,
  studentOfRollField,
  takenRolls,
} from "./rules";
import {
  promoteFieldErrors,
  promoteStudentsSchema,
  type PromoteStudentsValues,
} from "./schemas";

type Promoted = ActionResult<{ count: number }>;
type Db = Prisma.TransactionClient;

const CHANGED: Promoted = { ok: false, error: M.listChanged, code: "STALE" };
const CHECK_FIELDS = recordMessages(STUDENT_NOUNS).checkFields;
/** Room for a full class-section's updates. */
const TRANSACTION = { maxWait: 10_000, timeout: 30_000 };

export async function promoteStudents(input: unknown): Promise<Promoted> {
  const current = await requireRole("admin");
  const parsed = promoteStudentsSchema.safeParse(input);
  if (!parsed.success) return refusedInput(promoteFieldErrors(parsed.error));
  const values = parsed.data;
  const working = await getWorkingSession();
  // The page showed another session (switched in another tab since).
  if (!working || working.id !== values.sessionId) return CHANGED;

  try {
    return await promote(values, working, current.user.id);
  } catch (error) {
    if (lostRace(error)) {
      try {
        return await promote(values, working, current.user.id);
      } catch (again) {
        if (lostRace(again)) return CHANGED;
        logActionError("promote students", again);
        return { ok: false, error: M.promoteFailed };
      }
    }
    logActionError("promote students", error);
    return { ok: false, error: M.promoteFailed };
  }
}

/** Another save won the race (a unique index, or a deadlock's rollback). */
function lostRace(error: unknown): boolean {
  const code = prismaCode(error);
  return code === "P2002" || code === "P2034";
}

async function promote(
  values: PromoteStudentsValues,
  working: WorkingSession,
  userId: string,
): Promise<Promoted> {
  const ids = values.rows.map((row) => row.studentId);
  const from = { classId: values.fromClassId, sectionId: values.fromSectionId };
  const to = { classId: values.toClassId, sectionId: values.toSectionId };
  // Information only, so it is read before the transaction.
  const results = await promotionResults(working.id, from, ids);

  const outcome = await prisma.$transaction(async (tx): Promise<Promoted> => {
    await lockStudents(tx, ids);
    await tx.$queryRaw`SELECT id FROM student_enrollment WHERE session_id = ${working.id} AND student_id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;

    // BR-A1: both class-sections in an active Class Setup.
    if (
      !(await openInClassSetup(tx, from)) ||
      !(await openInClassSetup(tx, to))
    ) {
      return CHANGED;
    }
    // Each student still Active, with an Active enrollment in `from`.
    const enrollments = await tx.studentEnrollment.findMany({
      where: { sessionId: working.id, studentId: { in: ids } },
      select: {
        id: true,
        studentId: true,
        classId: true,
        sectionId: true,
        shiftId: true,
        rollNo: true,
        status: true,
        student: { select: { status: true } },
      },
    });
    const moves = values.rows.map((row) => ({
      row,
      enrollment: enrollments.find((e) => e.studentId === row.studentId),
    }));
    const listed = moves.flatMap(({ row, enrollment }) =>
      enrollment &&
      enrollment.status === "ACTIVE" &&
      enrollment.student.status === "ACTIVE" &&
      enrollment.classId === from.classId &&
      enrollment.sectionId === from.sectionId
        ? [{ row, enrollment }]
        : [],
    );
    if (listed.length !== values.rows.length) return CHANGED;

    // The target session: the working one, or the next (none of them may
    // have a class there yet).
    let target: { id: number | null; name: string } = working;
    if (values.target === "NEXT") {
      const name = nextSessionName(working.name);
      if (name === null) return CHANGED;
      const next = await tx.academicSession.findUnique({
        where: { name },
        select: { id: true, status: true },
      });
      if (next?.status === "INACTIVE") {
        const error = sessionInactive(name);
        return { ok: false, error, fieldErrors: { session: error } };
      }
      if (next) {
        const already = await tx.studentEnrollment.count({
          where: { sessionId: next.id, studentId: { in: ids } },
        });
        if (already > 0) return CHANGED;
      }
      target = { id: next?.id ?? null, name };
    }

    // BR-P1: each roll free in the target class-section.
    const [toNames] = await pairLabels(tx, [to]);
    const used =
      target.id === null
        ? []
        : await tx.studentEnrollment.findMany({
            where: {
              sessionId: target.id,
              ...to,
              rollNo: { in: values.rows.map((row) => row.rollNo) },
            },
            select: { rollNo: true, studentId: true },
          });
    const taken = takenRolls(
      values.rows,
      new Map(
        used.map((enrollment) => [enrollment.rollNo, enrollment.studentId]),
      ),
      toNames ?? { className: "", sectionName: "" },
    );
    if (taken.size > 0) return refusedRolls(taken);

    // Every check passed: only now is anything written.
    const targetId =
      target.id ??
      (
        await tx.academicSession.create({
          data: { name: target.name, status: "ACTIVE", isCurrent: false },
          select: { id: true },
        })
      ).id;
    if (values.target === "SAME") {
      for (const { row, enrollment } of listed) {
        await tx.studentEnrollment.update({
          where: { id: enrollment.id },
          data: { ...to, rollNo: row.rollNo },
        });
      }
    } else {
      await tx.studentEnrollment.createMany({
        data: listed.map(({ row, enrollment }) => ({
          studentId: row.studentId,
          sessionId: targetId,
          ...to,
          shiftId: enrollment.shiftId,
          rollNo: row.rollNo,
          status: "ACTIVE" as const,
        })),
      });
    }
    await tx.studentPromotion.createMany({
      data: listed.map(({ row, enrollment }) => ({
        studentId: row.studentId,
        fromSessionId: working.id,
        fromClassId: from.classId,
        fromSectionId: from.sectionId,
        fromRollNo: enrollment.rollNo,
        toSessionId: targetId,
        toClassId: to.classId,
        toSectionId: to.sectionId,
        toRollNo: row.rollNo,
        result: results.get(row.studentId) ?? "PENDING",
        promotedById: userId,
      })),
    });
    return { ok: true, data: { count: listed.length } };
  }, TRANSACTION);

  if (outcome.ok) revalidateStudents();
  return outcome;
}

/** The class is Active, in an Active Class Setup, with the Active section. */
async function openInClassSetup(
  tx: Db,
  pair: ClassSectionPair,
): Promise<boolean> {
  const setup = await tx.classSetup.findFirst({
    where: {
      classId: pair.classId,
      status: "ACTIVE",
      class: { status: "ACTIVE" },
      sections: {
        some: { sectionId: pair.sectionId, section: { status: "ACTIVE" } },
      },
    },
    select: { id: true },
  });
  return setup !== null;
}

/** Each refused roll under its row; nothing was saved. */
function refusedRolls(errors: ReadonlyMap<number, string>): Promoted {
  const fieldErrors: FieldErrors = {};
  for (const [studentId, message] of errors) {
    fieldErrors[rollField(studentId)] = message;
  }
  return { ok: false, error: CHECK_FIELDS, fieldErrors };
}

/**
 * The schema's refusal: the rows' roll messages under their rows, or the
 * request's own message (no student ticked, or a hand-made request).
 */
function refusedInput(fieldErrors: FieldErrors): Promoted {
  const rolls: FieldErrors = {};
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (message && studentOfRollField(field) !== null) rolls[field] = message;
  }
  if (Object.keys(rolls).length > 0) {
    return { ok: false, error: CHECK_FIELDS, fieldErrors: rolls };
  }
  const first = Object.values(fieldErrors).find(Boolean);
  return { ok: false, error: first ?? M.promoteFailed };
}

/**
 * The pages that show a student's class: both student lists with their
 * details pages (this page is under the admin's), and both guardian lists
 * (their Childs column).
 */
function revalidateStudents(): void {
  revalidatePath(STUDENTS_PATH.students, "layout");
  revalidatePath(TEACHER_STUDENTS_PATH.students, "layout");
  revalidatePath(STUDENTS_PATH.guardians);
  revalidatePath(TEACHER_STUDENTS_PATH.guardians);
}
