"use server";

// A-05/A-06 Class Setup: admin only (PRD §2.2). Each action checks the role
// first, validates with the form's schema, applies the rules (rules.ts) and
// writes in one transaction.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { deleteRecord, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { ACADEMIC_PATH, CLASS_SETUP_NOUNS } from "../entities";
import {
  classSetupErrors,
  type ClassSetupEditing,
  type ClassSetupFacts,
} from "./rules";
import { classSetupSchema, type ClassSetupValues } from "./schemas";

const m = recordMessages(CLASS_SETUP_NOUNS);
const PATH = ACADEMIC_PATH.classSetup;

type Saved = ActionResult<{ id: number }>;
type Db = Prisma.TransactionClient;

export async function createClassSetup(input: unknown): Promise<Saved> {
  await requireRole("admin");
  const parsed = classSetupSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const errors = await checkNew(tx, values);
      if (errors) return { kind: "refused", errors } as const;
      const setup = await tx.classSetup.create({
        data: {
          classId: values.classId,
          status: values.status,
          sections: {
            create: values.sectionIds.map((sectionId) => ({ sectionId })),
          },
        },
        select: { id: true },
      });
      return { kind: "created", id: setup.id } as const;
    });
    if (outcome.kind === "refused") return refused(outcome.errors);
    revalidatePath(PATH);
    return { ok: true, data: { id: outcome.id } };
  } catch (error) {
    return explainFailure(error, values, "create class setup");
  }
}

export async function updateClassSetup(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  await requireRole("admin");
  const setupId = recordIdSchema.safeParse(id);
  if (!setupId.success) return { ok: false, error: m.saveFailed };
  const parsed = classSetupSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const checked = await checkEdit(tx, values, setupId.data);
      if (checked === "gone") return "gone" as const;
      if (checked.errors) return { errors: checked.errors };
      const linked = checked.editing.sectionIds;

      await tx.classSetup.update({
        where: { id: setupId.data },
        data: { classId: values.classId, status: values.status },
      });
      // Unticked sections lose their link; kept links stay as they are.
      // BR-A1: nothing uses class-section pairs yet, so any section can be
      // removed. Once Subject Assign, routines or enrollment use the pairs,
      // removing a pair in use must be refused here.
      await tx.classSetupSection.deleteMany({
        where: {
          classSetupId: setupId.data,
          sectionId: { notIn: values.sectionIds },
        },
      });
      const added = values.sectionIds.filter(
        (sectionId) => !linked.includes(sectionId),
      );
      if (added.length > 0) {
        await tx.classSetupSection.createMany({
          data: added.map((sectionId) => ({
            classSetupId: setupId.data,
            sectionId,
          })),
        });
      }
      return "saved" as const;
    });
    if (outcome === "gone") return gone(m, PATH);
    if (outcome !== "saved") return refused(outcome.errors);
    revalidatePath(PATH);
    return { ok: true, data: { id: setupId.data } };
  } catch (error) {
    if (prismaCode(error) === "P2025") return gone(m, PATH);
    return explainFailure(error, values, "update class setup", setupId.data);
  }
}

// A real delete: its section links go with it (onDelete: Cascade); the class
// and the sections stay. BR-A1: once later modules use a setup's
// class-section pairs, deleting a setup in use must be refused here.
export async function deleteClassSetup(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  return deleteRecord(
    {
      nouns: CLASS_SETUP_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.classSetup.deleteMany({ where: { id: { in: ids } } }),
    },
    id,
  );
}

/** Why a new setup can't be saved, per field; null when it can. */
async function checkNew(
  db: Db,
  values: ClassSetupValues,
): Promise<FieldErrors | null> {
  return classSetupErrors(values, await readFacts(db, values));
}

/**
 * The same for an edit, which may keep its own inactive class and sections:
 * reads the setup as saved first ("gone" when it no longer exists).
 */
async function checkEdit(
  db: Db,
  values: ClassSetupValues,
  setupId: number,
): Promise<
  { errors: FieldErrors | null; editing: ClassSetupEditing } | "gone"
> {
  const saved = await db.classSetup.findUnique({
    where: { id: setupId },
    select: { classId: true, sections: { select: { sectionId: true } } },
  });
  if (!saved) return "gone";
  const editing: ClassSetupEditing = {
    setupId,
    classId: saved.classId,
    sectionIds: saved.sections.map((link) => link.sectionId),
  };
  const facts = await readFacts(db, values);
  return { errors: classSetupErrors(values, facts, editing), editing };
}

/** What the database says about the chosen class and sections. */
async function readFacts(
  db: Db,
  values: ClassSetupValues,
): Promise<ClassSetupFacts> {
  const schoolClass = await db.schoolClass.findUnique({
    where: { id: values.classId },
    select: { status: true },
  });
  const setupOfClass = await db.classSetup.findUnique({
    where: { classId: values.classId },
    select: { id: true },
  });
  const sections = await db.section.findMany({
    where: { id: { in: values.sectionIds } },
    select: { id: true, status: true },
  });
  return {
    classStatus: schoolClass?.status ?? null,
    setupIdOfClass: setupOfClass?.id ?? null,
    sections,
  };
}

function refused(fieldErrors: FieldErrors): ActionResult<never> {
  return { ok: false, error: m.checkFields, fieldErrors };
}

/**
 * The database refused the write: the class got a setup meanwhile (P2002),
 * or the class or a section was deleted meanwhile (P2003), between the
 * checks and the write. Check again to say which; anything else is logged
 * and shown as a plain message.
 */
async function explainFailure(
  error: unknown,
  values: ClassSetupValues,
  action: string,
  setupId?: number,
): Promise<ActionResult<never>> {
  const code = prismaCode(error);
  if (code === "P2002" || code === "P2003") {
    try {
      if (setupId === undefined) {
        const errors = await checkNew(prisma, values);
        if (errors) return refused(errors);
      } else {
        const checked = await checkEdit(prisma, values, setupId);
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
