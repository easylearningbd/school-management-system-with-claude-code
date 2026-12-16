"use server";

// A-09/A-10 Subject Assign: admin only (PRD §2.2). Each action checks the
// role first, validates with the form's schema, reads the working session
// (BR-G4), applies the rules (rules.ts) and writes in one transaction.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { deleteRecord, gone, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import { ACADEMIC_PATH, SUBJECT_ASSIGN_NOUNS } from "../entities";
import {
  diffItems,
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
      return "saved" as const;
    });
    if (outcome === "gone") return gone(m, PATH);
    if (outcome !== "saved") return refused(outcome.errors);
    revalidatePath(PATH);
    return { ok: true, data: { id: assignId.data } };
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
// (onDelete: Cascade); the class, section, subjects and teachers stay.
// Nothing points at an assign yet. Routines and exams will: then a delete
// in use must be refused here (BR-G3).
export async function deleteSubjectAssign(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const session = await getWorkingSession();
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
 * (P2002), or a choice was deleted meanwhile (P2003), between the checks and
 * the write. Check again to say which; anything else is logged and shown as
 * a plain message.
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
      }
    } catch (recheckError) {
      logActionError(action, recheckError);
      return { ok: false, error: m.saveFailed };
    }
  }
  logActionError(action, error);
  return { ok: false, error: m.saveFailed };
}
