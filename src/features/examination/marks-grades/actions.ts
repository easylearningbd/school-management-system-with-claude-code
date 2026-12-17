"use server";

// A-19/A-20 Marks Grade: admin only (PRD §2.2). Each action checks the role
// first and validates with the form's schema. BR-E1: a grade that will be
// Active may not share a whole percent with another Active grade. That rule
// spans rows, so no index can hold it: the check and the write run in one
// serializable transaction, where two admins saving overlapping grades at
// once can't both succeed (the second is refused, P2034, and tries again).
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import {
  deleteRecord,
  fieldRefused,
  gone,
  invalid,
  prismaCode,
} from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { findDuplicateName } from "@/lib/name-status";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { EXAMINATION_PATH, MARKS_GRADE_NOUNS } from "../entities";
import { overlapMessage, overlappingGrades } from "./rules";
import {
  MARKS_GRADE_MESSAGES,
  marksGradeSchema,
  type MarksGradeValues,
} from "./schemas";

const m = recordMessages(MARKS_GRADE_NOUNS);
const PATH = EXAMINATION_PATH.marksGrades;

const SERIALIZABLE = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
} as const;

type Saved = ActionResult<{ id: number }>;
type Refusal = { field: "name" | "percentFrom"; message: string };

export async function createMarksGrade(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = marksGradeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    // The new grade's id, or why it was refused.
    const result = await prisma.$transaction(
      async (tx): Promise<number | Refusal> => {
        const refusal = await checkGrade(tx, values);
        if (refusal) return refusal;
        const grade = await tx.marksGrade.create({
          data: values,
          select: { id: true },
        });
        return grade.id;
      },
      SERIALIZABLE,
    );
    if (typeof result !== "number") return refused(result);
    revalidatePath(PATH);
    return { ok: true, data: { id: result } };
  } catch (error) {
    return failed("create", error);
  }
}

export async function updateMarksGrade(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const gradeId = recordIdSchema.safeParse(id);
  if (!gradeId.success) return { ok: false, error: m.saveFailed };
  const parsed = marksGradeSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const refusal = await prisma.$transaction(async (tx) => {
      const found = await checkGrade(tx, values, gradeId.data);
      if (found) return found;
      // Making an inactive grade Active ran the same overlap check.
      await tx.marksGrade.update({ where: { id: gradeId.data }, data: values });
      return null;
    }, SERIALIZABLE);
    if (refusal) return refused(refusal);
    revalidatePath(PATH);
    return { ok: true, data: { id: gradeId.data } };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    return failed("update", error);
  }
}

// A real delete: nothing points at a grade, and results are worked out
// from the scale when shown (BR-E7). If Results ever stores grades, a grade
// that saved results use will need a rule here before it can go.
export async function deleteMarksGrade(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: MARKS_GRADE_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.marksGrade.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/**
 * BR-G1-style name rule and BR-E1, inside the save's transaction. The name
 * query finds "a+" for "A+" (the column's collation ignores case);
 * findDuplicateName leaves out the grade being edited. Only a grade that
 * will be Active is checked against the other Active grades.
 */
async function checkGrade(
  tx: Prisma.TransactionClient,
  values: MarksGradeValues,
  exceptId?: number,
): Promise<Refusal | null> {
  const sameName = await tx.marksGrade.findMany({
    where: { name: values.name },
    select: { id: true, name: true },
  });
  if (findDuplicateName(values.name, sameName, exceptId)) {
    return { field: "name", message: MARKS_GRADE_MESSAGES.duplicate };
  }
  if (values.status !== "ACTIVE") return null;
  const active = await tx.marksGrade.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      percentFrom: true,
      percentUpto: true,
      status: true,
    },
  });
  const clashes = overlappingGrades(values, active, exceptId);
  return clashes.length > 0
    ? { field: "percentFrom", message: overlapMessage(values, clashes) }
    : null;
}

function refused({ field, message }: Refusal): ActionResult<never> {
  return fieldRefused(m, field, message);
}

function failed(
  verb: "create" | "update",
  error: unknown,
): ActionResult<never> {
  // The unique index has the last word on names (two admins at once).
  if (prismaCode(error) === "P2002") {
    return refused({ field: "name", message: MARKS_GRADE_MESSAGES.duplicate });
  }
  // P2034: another save of the scale won the race; trying again re-checks.
  logActionError(`${verb} marks grade`, error);
  return { ok: false, error: m.saveFailed };
}
