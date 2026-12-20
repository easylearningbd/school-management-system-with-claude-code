"use server";

// A-45/A-46 Fees Master: admin only (PRD §2.2). Fees masters are
// session-scoped [S]: each action works in the admin's working session,
// and a fees master of another session is "no longer exists". Each action
// checks the role, validates with the form's schema (which also works out
// the fine fields, BR-F1), then checks what the schema can't: the group and
// the type exist, a new or changed choice is active (a saved inactive one
// stays), and the session has no other fees master with the same group and
// type. The unique index (P2002) has the last word. Once students have
// fees of a master (Fees Assign), it can't be deleted and its group, type
// and amount can't change: the update locks the row (FOR UPDATE) before it
// looks, and Fees Assign reads the masters it copies in share mode.
import { revalidatePath } from "next/cache";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import {
  deleteRecord,
  gone,
  invalid,
  prismaCode,
  type InUse,
  uniqueIndexOf,
} from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { fromIsoDate } from "@/lib/format";
import { centsOf } from "@/lib/money";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { feesMastersWithStudentFees } from "../assign/in-use";
import { FEES_MASTER_NOUNS, FEES_PATH } from "../entities";
import { changedLockedParts, FEES_MASTER_MESSAGES as M } from "./rules";
import { feesMasterSchema, type FeesMasterValues } from "./schemas";

const m = recordMessages(FEES_MASTER_NOUNS);
const PATH = FEES_PATH.masters;
const UNIQUE_INDEX = "uq_fees_master_session_group_type";

type Saved = ActionResult<{ id: number }>;
type Session = { id: number; name: string };
/** The group and type a fees master has now, on edit. */
type Kept = { feesGroupId: number; feesTypeId: number };

/** The fees master went away before the update's lock. */
class MasterGone extends Error {}

/** Students have fees of the master: these locked parts may not change. */
class LockedEdit extends Error {
  constructor(readonly parts: readonly string[]) {
    super("locked");
  }
}

function refused(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/** The duplicate message, under Fees Type: "Monthly fees + December tuition already has…". */
async function duplicateRefused(
  session: Session,
  values: FeesMasterValues,
): Promise<ActionResult<never>> {
  const [group, type] = await Promise.all([
    prisma.feesGroup.findUnique({
      where: { id: values.feesGroupId },
      select: { name: true },
    }),
    prisma.feesType.findUnique({
      where: { id: values.feesTypeId },
      select: { name: true },
    }),
  ]);
  return refused({
    feesTypeId: M.duplicate(group?.name ?? "", type?.name ?? "", session.name),
  });
}

/**
 * What the schema can't check, as field messages: the group and the type
 * exist, a new or changed one is active, and the pair is free in the
 * session. Null when the values can be saved.
 */
async function refusedValues(
  session: Session,
  values: FeesMasterValues,
  current: (Kept & { id: number }) | null,
): Promise<ActionResult<never> | null> {
  const [group, type] = await Promise.all([
    prisma.feesGroup.findUnique({
      where: { id: values.feesGroupId },
      select: { status: true },
    }),
    prisma.feesType.findUnique({
      where: { id: values.feesTypeId },
      select: { status: true },
    }),
  ]);
  const errors: FieldErrors = {};
  if (!group) errors.feesGroupId = M.selectGroup;
  else if (
    group.status !== "ACTIVE" &&
    values.feesGroupId !== current?.feesGroupId
  ) {
    errors.feesGroupId = M.groupInactive;
  }
  if (!type) errors.feesTypeId = M.selectType;
  else if (
    type.status !== "ACTIVE" &&
    values.feesTypeId !== current?.feesTypeId
  ) {
    errors.feesTypeId = M.typeInactive;
  }
  if (Object.keys(errors).length > 0) return refused(errors);

  const taken = await prisma.feesMaster.findFirst({
    where: {
      sessionId: session.id,
      feesGroupId: values.feesGroupId,
      feesTypeId: values.feesTypeId,
      ...(current ? { NOT: { id: current.id } } : {}),
    },
    select: { id: true },
  });
  return taken ? duplicateRefused(session, values) : null;
}

function masterData(values: FeesMasterValues) {
  return {
    feesGroupId: values.feesGroupId,
    feesTypeId: values.feesTypeId,
    dueDate: fromIsoDate(values.dueDate),
    amount: values.amount,
    fineType: values.fineType,
    finePercentage: values.finePercentage,
    fineAmount: values.fineAmount,
    status: values.status,
  };
}

/**
 * A failed write: the unique index (another admin saved the pair first),
 * or a group or type deleted meanwhile (P2003).
 */
async function refusedWrite(
  error: unknown,
  session: Session,
  values: FeesMasterValues,
  current: (Kept & { id: number }) | null,
): Promise<ActionResult<never> | null> {
  const code = prismaCode(error);
  if (code === "P2002" && uniqueIndexOf(error) === UNIQUE_INDEX) {
    return duplicateRefused(session, values);
  }
  if (code === "P2003") return refusedValues(session, values, current);
  return null;
}

export async function createFeesMaster(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = feesMasterSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let id: number;
  try {
    const problem = await refusedValues(session, values, null);
    if (problem) return problem;
    ({ id } = await prisma.feesMaster.create({
      data: { ...masterData(values), sessionId: session.id },
      select: { id: true },
    }));
  } catch (error) {
    const problem = await refusedWrite(error, session, values, null);
    if (problem) return problem;
    logActionError("create fees master", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id } };
}

export async function updateFeesMaster(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const masterId = recordIdSchema.safeParse(id);
  if (!masterId.success) return { ok: false, error: m.saveFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const parsed = feesMasterSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  let current: (Kept & { id: number }) | null = null;
  try {
    current = await prisma.feesMaster.findFirst({
      where: { id: masterId.data, sessionId: session.id },
      select: { id: true, feesGroupId: true, feesTypeId: true },
    });
    // Unknown, deleted meanwhile, or another session's.
    if (!current) return gone(m, PATH);
    const problem = await refusedValues(session, values, current);
    if (problem) return problem;
    await prisma.$transaction(async (tx) => {
      // Locked first: no fees can be assigned from it until this is saved.
      await tx.$queryRaw`SELECT id FROM fees_master WHERE id = ${masterId.data} FOR UPDATE`;
      const saved = await tx.feesMaster.findFirst({
        where: { id: masterId.data, sessionId: session.id },
        select: {
          feesGroupId: true,
          feesTypeId: true,
          amount: true,
          _count: { select: { studentFees: true } },
        },
      });
      if (!saved) throw new MasterGone();
      if (saved._count.studentFees > 0) {
        const changed = changedLockedParts(
          { ...saved, amount: centsOf(saved.amount) },
          { ...values, amount: centsOf(values.amount) },
        );
        if (changed.length > 0) throw new LockedEdit(changed);
      }
      await tx.feesMaster.update({
        where: { id: masterId.data },
        data: masterData(values),
        select: { id: true },
      });
    });
  } catch (error) {
    if (error instanceof MasterGone) return gone(m, PATH);
    if (error instanceof LockedEdit) {
      return {
        ok: false,
        error: M.locked,
        fieldErrors: Object.fromEntries(
          error.parts.map((part) => [part, M.locked]),
        ),
      };
    }
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    const problem = await refusedWrite(error, session, values, current);
    if (problem) return problem;
    logActionError("update fees master", error);
    return { ok: false, error: m.saveFailed };
  }
  revalidatePath(PATH);
  return { ok: true, data: { id: masterId.data } };
}

// BR-G3: a fees master that students have fees of (Fees Assign) can't be
// deleted. This check says why first; the foreign key
// (student_fee.fees_master_id, onDelete: Restrict) refuses it too, and
// deleteRecord then gives the same message.
const FEES_MASTER_IN_USE: readonly InUse[] = [
  { find: feesMastersWithStudentFees, one: M.inUse, many: M.inUse },
];

/** A real delete of a fees master of the working session. */
export async function deleteFeesMaster(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  return deleteRecord(
    {
      nouns: FEES_MASTER_NOUNS,
      messages: m,
      path: PATH,
      inUse: FEES_MASTER_IN_USE,
      // Another session's id deletes nothing: "no longer exists".
      remove: (ids) =>
        prisma.feesMaster.deleteMany({
          where: { id: { in: ids }, sessionId: session.id },
        }),
    },
    id,
  );
}
