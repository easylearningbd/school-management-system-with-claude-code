"use server";

// A-21/A-22 Exam Assign: admin only (PRD §2.2; teachers only read assigns
// later, in Marks Register). Each action checks the role first, validates
// with the form's schema, reads the working session (BR-G4), applies the
// rules (rules.ts) and writes in one transaction. A save makes one assign
// per exam type x section x subject (OQ-15): all of them, or none when any
// exists already (BR-E2). The total is the sum of the parts, computed here
// as a Decimal; the client never sends it. Once an assign has a marks
// register (A-24), its parts are locked and it can't be deleted.
import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { gone, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { EXAM_ASSIGN_NOUNS, EXAMINATION_PATH } from "../entities";
import {
  cardFieldErrors,
  combinations,
  commonSubjects,
  duplicateLabels,
  EXAM_ASSIGN_MESSAGES,
  examAssignProblems,
  totalOf,
  type Combination,
  type ExamAssignFacts,
} from "./rules";
import {
  examAssignFieldErrors,
  examAssignPartsSchema,
  examAssignSchema,
  type ExamAssignValues,
} from "./schemas";

const M = EXAM_ASSIGN_MESSAGES;
const m = recordMessages(EXAM_ASSIGN_NOUNS);
const PATH = EXAMINATION_PATH.examAssign;

type Db = Prisma.TransactionClient;
type Part = { title: string; mark: string };

/** The subjects the Add page offers for a class and its ticked sections. */
export type AssignableSubject = { id: number; label: string };

const assignableSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionIds: z
    .array(recordIdSchema, { error: M.sectionsRequired })
    .min(1, M.sectionsRequired)
    .max(50, M.sectionsRequired),
});

/**
 * The subjects in this session's active Subject Assign of EVERY ticked
 * section of the class, active ones only, by name (commonSubjects). A
 * section with no active assign has none, so none are common.
 */
export async function getAssignableSubjects(
  input: unknown,
): Promise<ActionResult<{ subjects: AssignableSubject[] }>> {
  await requireRole("admin");
  const parsed = assignableSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.sectionsRequired };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const { classId, sectionIds } = parsed.data;
  try {
    const assigns = await prisma.subjectAssign.findMany({
      where: {
        sessionId: session.id,
        classId,
        sectionId: { in: sectionIds },
        status: "ACTIVE",
      },
      select: {
        sectionId: true,
        items: {
          where: { subject: { status: "ACTIVE" } },
          select: { subject: { select: { id: true, name: true } } },
        },
      },
    });
    const bySection = sectionIds.map((sectionId) =>
      (assigns.find((assign) => assign.sectionId === sectionId)?.items ?? [])
        .map(({ subject }) => ({ id: subject.id, label: subject.name }))
        .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id),
    );
    return { ok: true, data: { subjects: commonSubjects(bySection) } };
  } catch (error) {
    logActionError("load exam assign subjects", error);
    return { ok: false, error: M.loadSubjectsFailed };
  }
}

export async function createExamAssigns(
  input: unknown,
): Promise<ActionResult<{ count: number }>> {
  await requireRole("admin");
  const parsed = examAssignSchema().safeParse(input);
  if (!parsed.success) return refused(examAssignFieldErrors(parsed.error));
  const values = parsed.data;
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const sessionId = session.id;
  const wanted = combinationsOf(values);

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const facts = await readFacts(tx, values, sessionId);
      const errors = examAssignProblems(values, facts);
      if (errors) return { kind: "refused", errors } as const;
      const labels = await duplicatesOf(tx, values, sessionId, facts);
      if (labels.length > 0) return { kind: "duplicate", labels } as const;

      const partsOf = new Map<number, Part[]>(
        values.subjects.map((card) => [card.subjectId, card.parts]),
      );
      // Three statements whatever the count: the assigns, their ids, the parts.
      await tx.examAssign.createMany({
        data: wanted.map((combination) => ({
          sessionId,
          classId: values.classId,
          ...combination,
          totalMark: totalText(partsOf.get(combination.subjectId) ?? []),
        })),
      });
      const created = await tx.examAssign.findMany({
        where: whereCombinations(values, sessionId),
        select: { id: true, subjectId: true },
      });
      await tx.examAssignPart.createMany({
        data: created.flatMap((assign) =>
          (partsOf.get(assign.subjectId) ?? []).map((part, index) => ({
            examAssignId: assign.id,
            title: part.title,
            mark: part.mark,
            sortOrder: index,
          })),
        ),
      });
      return { kind: "created", count: created.length } as const;
    });
    if (outcome.kind === "refused") return refused(outcome.errors);
    if (outcome.kind === "duplicate") return duplicate(outcome.labels);
    revalidatePath(PATH);
    return { ok: true, data: { count: outcome.count } };
  } catch (error) {
    // Another save made one of the combinations meanwhile (uq_exam_assign),
    // or deleted a choice (P2003): say which, as before the write.
    const code = prismaCode(error);
    if (code === "P2002" || code === "P2003") {
      try {
        const facts = await readFacts(prisma, values, sessionId);
        const errors = examAssignProblems(values, facts);
        if (errors) return refused(errors);
        const labels = await duplicatesOf(prisma, values, sessionId, facts);
        if (labels.length > 0) return duplicate(labels);
      } catch (recheckError) {
        logActionError("create exam assigns", recheckError);
        return { ok: false, error: m.saveFailed };
      }
    }
    logActionError("create exam assigns", error);
    return { ok: false, error: m.saveFailed };
  }
}

/**
 * The Edit page: the one assign's parts are replaced and its total is
 * computed again, in one transaction. Its exam type, class, section and
 * subject stay.
 */
export async function updateExamAssignParts(
  id: unknown,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  await requireRole("admin");
  const assignId = recordIdSchema.safeParse(id);
  if (!assignId.success) return { ok: false, error: m.saveFailed };
  const parsed = examAssignPartsSchema().safeParse(input);
  if (!parsed.success) return refused(examAssignFieldErrors(parsed.error));
  const { parts } = parsed.data;
  const session = await getWorkingSession();
  if (!session) return gone(m, PATH);
  const sessionId = session.id;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const assign = await tx.examAssign.findFirst({
        where: { id: assignId.data, sessionId },
        select: {
          id: true,
          subject: { select: { name: true } },
          marksRegister: { select: { id: true } },
        },
      });
      if (!assign) return "gone" as const;
      if (assign.marksRegister) return "locked" as const;
      const errors = cardFieldErrors("", parts, assign.subject.name);
      if (Object.keys(errors).length > 0) return { errors };
      await tx.examAssignPart.deleteMany({
        where: { examAssignId: assign.id },
      });
      await tx.examAssignPart.createMany({
        data: parts.map((part, index) => ({
          examAssignId: assign.id,
          title: part.title,
          mark: part.mark,
          sortOrder: index,
        })),
      });
      await tx.examAssign.update({
        where: { id: assign.id },
        data: { totalMark: totalText(parts) },
      });
      return "saved" as const;
    });
    if (outcome === "gone") return gone(m, PATH);
    if (outcome === "locked") {
      return { ok: false, error: M.marksLocked, code: "IN_USE" };
    }
    if (outcome !== "saved") return refused(outcome.errors);
    revalidatePath(PATH);
    return { ok: true, data: { id: assignId.data } };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    // A marks entry made meanwhile still points at an old part.
    if (prismaCode(error) === "P2003") {
      return { ok: false, error: M.marksLocked, code: "IN_USE" };
    }
    logActionError("update exam assign", error);
    return { ok: false, error: m.saveFailed };
  }
}

/** Deletes one of the working session's assigns and its parts, in one transaction. */
export async function deleteExamAssign(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const assignId = recordIdSchema.safeParse(id);
  if (!assignId.success) return { ok: false, error: m.deleteFailed };
  const session = await getWorkingSession();
  if (!session) return gone(m, PATH);
  const sessionId = session.id;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const assign = await tx.examAssign.findFirst({
        where: { id: assignId.data, sessionId },
        select: { id: true, marksRegister: { select: { id: true } } },
      });
      if (!assign) return "gone" as const;
      if (assign.marksRegister) return "hasMarks" as const;
      await tx.examAssignPart.deleteMany({
        where: { examAssignId: assign.id },
      });
      await tx.examAssign.delete({ where: { id: assign.id } });
      return "deleted" as const;
    });
    if (outcome === "gone") return gone(m, PATH);
    if (outcome === "hasMarks") {
      return { ok: false, error: M.hasMarks, code: "IN_USE" };
    }
    revalidatePath(PATH);
    return { ok: true };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    // A marks register made meanwhile (the foreign key, BR-G3).
    if (prismaCode(error) === "P2003") {
      return { ok: false, error: M.hasMarks, code: "IN_USE" };
    }
    logActionError("delete exam assign", error);
    return { ok: false, error: m.deleteFailed };
  }
}

// ---------------------------------------------------------------- Helpers

/** "100.00": the parts' sum as a Decimal, saved as text (never a float). */
function totalText(parts: readonly Part[]): string {
  return totalOf(parts.map((part) => part.mark)).toFixed(2);
}

function combinationsOf(values: ExamAssignValues): Combination[] {
  return combinations(
    values.examTypeIds,
    values.sectionIds,
    values.subjects.map((card) => card.subjectId),
  );
}

/**
 * Every row of the save's combinations: the choices are a cross product,
 * so "in" on each column finds exactly them.
 */
function whereCombinations(
  values: ExamAssignValues,
  sessionId: number,
): Prisma.ExamAssignWhereInput {
  return {
    sessionId,
    classId: values.classId,
    examTypeId: { in: values.examTypeIds },
    sectionId: { in: values.sectionIds },
    subjectId: { in: values.subjects.map((card) => card.subjectId) },
  };
}

/** The combinations of the save that are assigned already, named. */
async function duplicatesOf(
  db: Db,
  values: ExamAssignValues,
  sessionId: number,
  facts: ExamAssignFacts,
): Promise<string[]> {
  const existing = await db.examAssign.findMany({
    where: whereCombinations(values, sessionId),
    select: { examTypeId: true, sectionId: true, subjectId: true },
  });
  if (existing.length === 0) return [];
  const nameIn =
    (list: readonly { id: number; name: string }[]) => (id: number) =>
      list.find((item) => item.id === id)?.name ?? "";
  return duplicateLabels(combinationsOf(values), existing, {
    className: facts.schoolClass?.name ?? "",
    examTypeName: nameIn(facts.examTypes),
    sectionName: nameIn(facts.sections),
    subjectName: nameIn(facts.subjects),
  });
}

/** What the database says about the chosen types, class, sections and subjects. */
async function readFacts(
  db: Db,
  values: ExamAssignValues,
  sessionId: number,
): Promise<ExamAssignFacts> {
  const subjectIds = values.subjects.map((card) => card.subjectId);
  // One query at a time: they share the transaction's connection.
  const examTypes = await db.examType.findMany({
    where: { id: { in: values.examTypeIds } },
    select: { id: true, name: true, status: true },
  });
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: values.classId },
    select: {
      name: true,
      status: true,
      classSetup: {
        select: { status: true, sections: { select: { sectionId: true } } },
      },
    },
  });
  const sections = await db.section.findMany({
    where: { id: { in: values.sectionIds } },
    select: { id: true, name: true, status: true },
  });
  const assigns = await db.subjectAssign.findMany({
    where: {
      sessionId,
      classId: values.classId,
      sectionId: { in: values.sectionIds },
      status: "ACTIVE",
    },
    select: { sectionId: true, items: { select: { subjectId: true } } },
  });
  const subjects = await db.subject.findMany({
    where: { id: { in: subjectIds } },
    select: { id: true, name: true, status: true },
  });
  return {
    examTypes,
    schoolClass: schoolClass
      ? {
          name: schoolClass.name,
          status: schoolClass.status,
          setupStatus: schoolClass.classSetup?.status ?? null,
          linkedSectionIds:
            schoolClass.classSetup?.sections.map((link) => link.sectionId) ??
            [],
        }
      : null,
    sections,
    assignedSubjectIds: new Map(
      assigns.map((assign) => [
        assign.sectionId,
        assign.items.map((item) => item.subjectId),
      ]),
    ),
    subjects,
  };
}

function refused(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/** Nothing was saved: the banner lists what is assigned already. */
function duplicate(labels: readonly string[]): ActionResult<never> {
  return { ok: false, error: M.duplicates(labels), code: "DUPLICATE" };
}
