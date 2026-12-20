"use server";

// Fees Assign: admin only (PRD §2.2). Fees assigns are session-scoped [S]:
// every action works in the admin's working session, and an assign of
// another session is "no longer exists". A save is the ticked students ×
// the ticked fees: missing student fees are added (one a student has
// already, from any assign, is skipped by the unique index), and this
// assign's fees outside the selection are removed, unless one has a
// payment: then nothing is saved. Every check runs in the save's
// transaction, before anything is written; the assign row is locked first
// (FOR UPDATE) and the fees masters read in share mode, so their amounts
// can't change under the copy (Fees Master's lock).
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import { classSectionName } from "@/features/routines/class-routine/rules";
import { fullName } from "@/features/students/students/rules";
import { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { gone, invalid, prismaCode, uniqueIndexOf } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { FEES_ASSIGN_NOUNS, FEES_PATH } from "../entities";
import { assignStudents, feesAssignView } from "./queries";
import {
  assignPlan,
  FEES_ASSIGN_MESSAGES as M,
  isStudentShown,
  feeWithPaymentsIn,
  type SavedFee,
} from "./rules";
import {
  feesAssignSchema,
  type AssignStudent,
  type FeesAssignSaved,
  type FeesAssignValues,
  type FeesAssignViewRow,
} from "./schemas";

const m = recordMessages(FEES_ASSIGN_NOUNS);
const PATH = FEES_PATH.assign;
const UNIQUE_INDEX = "uq_fees_assign_session_group_class_section";

type Db = Prisma.TransactionClient;
type Session = { id: number; name: string };
/** The group, class and section of an assign: fixed once it exists. */
type AssignKey = { feesGroupId: number; classId: number; sectionId: number };
type CurrentAssign = AssignKey & {
  id: number;
  studentCategoryId: number | null;
};

/** A save or delete refused inside its transaction: nothing was written. */
class Refused extends Error {
  constructor(readonly result: ActionResult<never>) {
    super("refused");
  }
}

/** The session has an assign of the group for the class-section already. */
class AssignExists extends Error {}

function refused(fieldErrors: FieldErrors): Refused {
  return new Refused({ ok: false, error: m.checkFields, fieldErrors });
}

function revalidateAssigns(): void {
  revalidatePath(PATH);
  // A fees master with student fees is locked on its edit page.
  revalidatePath(FEES_PATH.masters);
}

// ---------------------------------------------------------------- Reads

const studentsSchema = z.object({
  classId: selectedId(M.selectClass),
  sectionId: selectedId(M.selectSection),
  /** On edit: the assign, whose own class-section and students count. */
  assignId: recordIdSchema.nullish(),
});

/**
 * The form's Students List: a class-section's students, and on edit the
 * students the assign has (the filters apply in the form).
 */
export async function getFeesAssignStudents(
  input: unknown,
): Promise<ActionResult<{ students: AssignStudent[] }>> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = studentsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.selectSection };
  const { assignId = null, ...pair } = parsed.data;
  try {
    let where = { ...pair, assignId: null as number | null };
    if (assignId !== null) {
      const saved = await prisma.feesAssign.findFirst({
        where: { id: assignId, sessionId: session.id },
        select: { id: true, classId: true, sectionId: true },
      });
      if (!saved) return { ok: false, error: m.notFound, code: "NOT_FOUND" };
      where = {
        classId: saved.classId,
        sectionId: saved.sectionId,
        assignId: saved.id,
      };
    }
    const students = await assignStudents(prisma, {
      sessionId: session.id,
      ...where,
    });
    return { ok: true, data: { students } };
  } catch (error) {
    logActionError("load fees assign students", error);
    return { ok: false, error: M.loadFailed };
  }
}

/** The list's Students List modal: each student's fees of the assign. */
export async function getFeesAssignView(
  id: unknown,
): Promise<ActionResult<{ rows: FeesAssignViewRow[] }>> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const assignId = recordIdSchema.safeParse(id);
  if (!assignId.success) return { ok: false, error: m.notFound };
  try {
    const rows = await feesAssignView(assignId.data, session.id);
    if (!rows) return { ok: false, error: m.notFound, code: "NOT_FOUND" };
    return { ok: true, data: { rows } };
  } catch (error) {
    logActionError("load fees assign students view", error);
    return { ok: false, error: M.loadFailed };
  }
}

// ---------------------------------------------------------------- Save

/** "Monthly fees is already assigned to One (A)…": its Edit page opens. */
async function existsResult(
  sessionId: number,
  key: AssignKey,
): Promise<ActionResult<never> | null> {
  const existing = await prisma.feesAssign.findFirst({
    where: { sessionId, ...key },
    select: {
      id: true,
      feesGroup: { select: { name: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  });
  if (!existing) return null;
  return {
    ok: false,
    code: "EXISTS",
    existingId: existing.id,
    error: M.exists(
      existing.feesGroup.name,
      classSectionName(existing.class.name, existing.section.name),
    ),
  };
}

/** The assign of the session, locked for this save; refused when gone. */
async function lockedAssign(
  tx: Db,
  id: number,
  sessionId: number,
): Promise<CurrentAssign> {
  await tx.$queryRaw`SELECT id FROM fees_assign WHERE id = ${id} FOR UPDATE`;
  const current = await tx.feesAssign.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      feesGroupId: true,
      classId: true,
      sectionId: true,
      studentCategoryId: true,
    },
  });
  if (!current) throw new Refused(gone(m, PATH));
  return current;
}

/**
 * A new assign: the group is active and not for online admission (BR-F6),
 * the class-section is one Class Setup offers (BR-A1), and the session has
 * no assign of the group for it yet.
 */
async function checkNewAssign(
  tx: Db,
  sessionId: number,
  key: AssignKey,
): Promise<void> {
  const errors: FieldErrors = {};
  const group = await tx.feesGroup.findUnique({
    where: { id: key.feesGroupId },
    select: { status: true, isOnlineAdmissionFee: true },
  });
  if (!group) errors.feesGroupId = M.selectGroup;
  else if (group.isOnlineAdmissionFee) errors.feesGroupId = M.admissionGroup;
  else if (group.status !== "ACTIVE") errors.feesGroupId = M.groupInactive;
  const schoolClass = await tx.schoolClass.findUnique({
    where: { id: key.classId },
    select: {
      status: true,
      classSetup: {
        select: {
          status: true,
          sections: {
            where: { sectionId: key.sectionId },
            select: { section: { select: { status: true } } },
          },
        },
      },
    },
  });
  const setup = schoolClass?.classSetup;
  if (schoolClass?.status !== "ACTIVE" || setup?.status !== "ACTIVE") {
    errors.classId = M.selectClass;
  } else if (setup.sections[0]?.section.status !== "ACTIVE") {
    errors.sectionId = M.selectSection;
  }
  if (Object.keys(errors).length > 0) throw refused(errors);
  const taken = await tx.feesAssign.findFirst({
    where: { sessionId, ...key },
    select: { id: true },
  });
  if (taken) throw new AssignExists();
}

/** The Student Category filter: it exists, and a newly chosen one is active. */
async function checkCategory(
  tx: Db,
  categoryId: number | null,
  keptId: number | null,
): Promise<void> {
  if (categoryId === null) return;
  const category = await tx.studentCategory.findUnique({
    where: { id: categoryId },
    select: { status: true },
  });
  if (!category) throw refused({ studentCategoryId: M.categoryGone });
  if (category.status !== "ACTIVE" && categoryId !== keptId) {
    throw refused({ studentCategoryId: M.categoryInactive });
  }
}

/**
 * The ticked fees, read in share mode: each is a fees master of the group
 * in the session, active unless the assign has it already.
 */
async function checkedMasters(
  tx: Db,
  sessionId: number,
  feesGroupId: number,
  ids: readonly number[],
  savedIds: ReadonlySet<number>,
) {
  await tx.$queryRaw`SELECT id FROM fees_master WHERE id IN (${Prisma.join(ids)}) ORDER BY id LOCK IN SHARE MODE`;
  const masters = await tx.feesMaster.findMany({
    where: { id: { in: [...ids] } },
    select: {
      id: true,
      sessionId: true,
      feesGroupId: true,
      status: true,
      amount: true,
    },
  });
  const offered = masters.filter(
    (master) =>
      master.sessionId === sessionId &&
      master.feesGroupId === feesGroupId &&
      (master.status === "ACTIVE" || savedIds.has(master.id)),
  );
  if (offered.length !== ids.length) {
    throw new Refused({
      ok: false,
      error: M.feesChanged,
      fieldErrors: { feesMasterIds: M.feesChanged },
      code: "STALE",
    });
  }
  return offered;
}

/** The ticked students: each one the form may show with these filters. */
async function checkStudents(
  tx: Db,
  where: AssignKey & { sessionId: number; assignId: number | null },
  values: FeesAssignValues,
): Promise<void> {
  const offered = await assignStudents(tx, where);
  const filters = {
    gender: values.gender,
    categoryId: values.studentCategoryId,
  };
  const shown = new Set(
    offered
      .filter((student) => isStudentShown(student, filters))
      .map((student) => student.id),
  );
  if (!values.studentIds.every((id) => shown.has(id))) {
    throw new Refused({
      ok: false,
      error: M.studentsChanged,
      fieldErrors: { studentIds: M.studentsChanged },
      code: "STALE",
    });
  }
}

/** "Dave Carter's January tuition has payment history, so it can't be removed." */
async function historyRefusal(tx: Db, fee: SavedFee): Promise<Refused> {
  const row = await tx.studentFee.findUniqueOrThrow({
    where: { id: fee.id },
    select: {
      student: { select: { firstName: true, lastName: true } },
      feesMaster: { select: { feesType: { select: { name: true } } } },
    },
  });
  return new Refused({
    ok: false,
    error: M.paymentHistory(
      fullName(row.student),
      row.feesMaster.feesType.name,
    ),
  });
}

async function saveIn(
  tx: Db,
  session: Session,
  userId: string,
  assignId: number | null,
  values: FeesAssignValues,
): Promise<FeesAssignSaved> {
  const current =
    assignId === null ? null : await lockedAssign(tx, assignId, session.id);
  // Group, class and section are locked on edit: the saved ones count.
  const key: AssignKey = current ?? {
    feesGroupId: values.feesGroupId,
    classId: values.classId,
    sectionId: values.sectionId,
  };
  if (!current) await checkNewAssign(tx, session.id, key);
  await checkCategory(
    tx,
    values.studentCategoryId,
    current?.studentCategoryId ?? null,
  );
  const fees: SavedFee[] = current
    ? (
        await tx.studentFee.findMany({
          where: { feesAssignId: current.id },
          select: {
            id: true,
            studentId: true,
            feesMasterId: true,
            _count: { select: { payments: true } },
          },
        })
      ).map((fee) => ({
        id: fee.id,
        studentId: fee.studentId,
        feesMasterId: fee.feesMasterId,
        hasPayments: fee._count.payments > 0,
      }))
    : [];
  const masters = await checkedMasters(
    tx,
    session.id,
    key.feesGroupId,
    values.feesMasterIds,
    new Set(fees.map((fee) => fee.feesMasterId)),
  );
  await checkStudents(
    tx,
    { ...key, sessionId: session.id, assignId: current?.id ?? null },
    values,
  );
  const plan = assignPlan(fees, values.studentIds, values.feesMasterIds);
  const withPayments = feeWithPaymentsIn(plan.remove);
  if (withPayments) throw await historyRefusal(tx, withPayments);

  const filters = {
    gender: values.gender,
    studentCategoryId: values.studentCategoryId,
    updatedById: userId,
  };
  const id = current
    ? (
        await tx.feesAssign.update({
          where: { id: current.id },
          data: filters,
          select: { id: true },
        })
      ).id
    : (
        await tx.feesAssign.create({
          data: {
            sessionId: session.id,
            ...key,
            ...filters,
            createdById: userId,
          },
          select: { id: true },
        })
      ).id;

  let removed = 0;
  if (plan.remove.length > 0) {
    ({ count: removed } = await tx.studentFee.deleteMany({
      where: {
        id: { in: plan.remove.map((fee) => fee.id) },
        feesAssignId: id,
        payments: { none: {} },
      },
    }));
    // A payment came in since the read: undo the whole save.
    if (removed !== plan.remove.length) {
      throw new Refused({
        ok: false,
        error: M.changedMeanwhile,
        code: "STALE",
      });
    }
  }
  let added = 0;
  if (plan.create.length > 0) {
    const amountOf = new Map(
      masters.map((master) => [master.id, master.amount]),
    );
    ({ count: added } = await tx.studentFee.createMany({
      data: plan.create.map((pair) => {
        const amount = amountOf.get(pair.feesMasterId);
        if (amount === undefined) throw new Error("an unchecked fees master");
        // Copied when assigned: a later change of the master doesn't move it.
        return {
          feesAssignId: id,
          studentId: pair.studentId,
          feesMasterId: pair.feesMasterId,
          amount,
        };
      }),
      // A student who has the fee already (another assign) is skipped.
      skipDuplicates: true,
    }));
  }
  return { id, added, removed, skipped: plan.create.length - added };
}

/**
 * Creates the assign (id null) or saves the edit of one of the working
 * session's assigns.
 */
export async function saveFeesAssign(
  id: unknown,
  input: unknown,
): Promise<ActionResult<FeesAssignSaved>> {
  const { user } = await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  let assignId: number | null = null;
  if (id !== null) {
    const parsedId = recordIdSchema.safeParse(id);
    if (!parsedId.success) return { ok: false, error: m.saveFailed };
    assignId = parsedId.data;
  }
  const parsed = feesAssignSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;
  const key: AssignKey = {
    feesGroupId: values.feesGroupId,
    classId: values.classId,
    sectionId: values.sectionId,
  };

  let saved: FeesAssignSaved;
  try {
    saved = await prisma.$transaction(
      (tx) => saveIn(tx, session, user.id, assignId, values),
      { timeout: 20_000 },
    );
  } catch (error) {
    // Found by the check, or saved by another admin first (the unique
    // index): its Edit page opens.
    if (
      error instanceof AssignExists ||
      (prismaCode(error) === "P2002" && uniqueIndexOf(error) === UNIQUE_INDEX)
    ) {
      const result = await existsResult(session.id, key);
      if (result) return result;
      return { ok: false, error: m.saveFailed };
    }
    if (error instanceof Refused) return error.result;
    // A student, fee, category or the group was deleted meanwhile.
    if (prismaCode(error) === "P2003") {
      return { ok: false, error: M.changedMeanwhile, code: "STALE" };
    }
    logActionError("save fees assign", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidateAssigns();
  return { ok: true, data: saved };
}

// ---------------------------------------------------------------- Delete

/**
 * Deletes one of the working session's assigns and its student fees, in one
 * transaction; refused once any of its fees has a payment.
 */
export async function deleteFeesAssign(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const assignId = recordIdSchema.safeParse(id);
  if (!assignId.success) return { ok: false, error: m.deleteFailed };
  try {
    await prisma.$transaction(async (tx) => {
      await lockedAssign(tx, assignId.data, session.id);
      // Payments are never deleted, so a fee with any (reverted too) stays.
      const withPayments = await tx.studentFee.count({
        where: { feesAssignId: assignId.data, payments: { some: {} } },
      });
      if (withPayments > 0) {
        throw new Refused({
          ok: false,
          error: M.deleteHistory,
          code: "IN_USE",
        });
      }
      await tx.studentFee.deleteMany({
        where: { feesAssignId: assignId.data, payments: { none: {} } },
      });
      // A fee paid meanwhile is still there: the foreign key refuses this.
      await tx.feesAssign.delete({ where: { id: assignId.data } });
    });
  } catch (error) {
    if (error instanceof Refused) return error.result;
    if (prismaCode(error) === "P2003") {
      return { ok: false, error: M.deleteHistory, code: "IN_USE" };
    }
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    logActionError("delete fees assign", error);
    return { ok: false, error: m.deleteFailed };
  }
  revalidateAssigns();
  return { ok: true };
}
