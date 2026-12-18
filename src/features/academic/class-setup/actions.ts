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
  sectionsInUseMessage,
  sectionsWithStudentsMessage,
  type ClassSetupEditing,
  type ClassSetupFacts,
} from "./rules";
import {
  CLASS_SETUP_MESSAGES,
  classSetupSchema,
  type ClassSetupValues,
} from "./schemas";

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
      const inUse = await pairsInUse(tx, checked.editing, values);
      if (inUse) return { errors: inUse };
      const linked = checked.editing.sectionIds;

      await tx.classSetup.update({
        where: { id: setupId.data },
        data: { classId: values.classId, status: values.status },
      });
      // Unticked sections lose their link; kept links stay as they are.
      // A pair in use (students, Subject Assign, the class routine) was
      // refused above (BR-A1).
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
// and the sections stay. A setup whose sections have students in the class,
// or whose class Subject Assign, the class routine, the exam routine, an
// exam assign or a homework uses (in any session), can't be deleted (BR-A1,
// BR-G3). No foreign key points from student_enrollment, subject_assign,
// class_routine, exam_routine, exam_assign or homework to the setup, so
// these checks are the guard.
export async function deleteClassSetup(id: unknown): Promise<ActionResult> {
  await requireRole("admin");
  const setupId = recordIdSchema.safeParse(id);
  if (setupId.success) {
    try {
      const names = await sectionsWithStudents(setupId.data);
      if (names.length > 0) {
        return {
          ok: false,
          error: sectionsWithStudentsMessage(names),
          code: "IN_USE",
        };
      }
    } catch (error) {
      logActionError("delete class setup", error);
      return { ok: false, error: m.deleteFailed };
    }
  }
  return deleteRecord(
    {
      nouns: CLASS_SETUP_NOUNS,
      messages: m,
      path: PATH,
      remove: (ids) =>
        prisma.classSetup.deleteMany({ where: { id: { in: ids } } }),
      inUse: [
        {
          find: (ids) =>
            setupsWhoseClass(ids, { subjectAssigns: { some: {} } }),
          one: CLASS_SETUP_MESSAGES.setupInUse,
          many: CLASS_SETUP_MESSAGES.setupsInUse,
        },
        {
          find: (ids) => setupsWhoseClass(ids, { classRoutines: { some: {} } }),
          one: CLASS_SETUP_MESSAGES.setupInRoutine,
          many: CLASS_SETUP_MESSAGES.setupsInRoutine,
        },
        {
          find: (ids) => setupsWhoseClass(ids, { examRoutines: { some: {} } }),
          one: CLASS_SETUP_MESSAGES.setupInExamRoutine,
          many: CLASS_SETUP_MESSAGES.setupsInExamRoutine,
        },
        {
          find: (ids) => setupsWhoseClass(ids, { examAssigns: { some: {} } }),
          one: CLASS_SETUP_MESSAGES.setupInExamAssign,
          many: CLASS_SETUP_MESSAGES.setupsInExamAssign,
        },
        {
          find: (ids) => setupsWhoseClass(ids, { homeworks: { some: {} } }),
          one: CLASS_SETUP_MESSAGES.setupInHomework,
          many: CLASS_SETUP_MESSAGES.setupsInHomework,
        },
      ],
    },
    id,
  );
}

/** The setups, of `ids`, whose class matches `where`. */
async function setupsWhoseClass(
  ids: number[],
  where: Prisma.SchoolClassWhereInput,
): Promise<number[]> {
  const used = await prisma.classSetup.findMany({
    where: { id: { in: ids }, class: where },
    select: { id: true },
  });
  return used.map((setup) => setup.id);
}

/** The setup's sections, by name, with students enrolled in its class. */
async function sectionsWithStudents(setupId: number): Promise<string[]> {
  const setup = await prisma.classSetup.findUnique({
    where: { id: setupId },
    select: { classId: true, sections: { select: { sectionId: true } } },
  });
  if (!setup) return [];
  const sections = await prisma.section.findMany({
    where: {
      id: { in: setup.sections.map((link) => link.sectionId) },
      enrollments: { some: { classId: setup.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return sections.map((section) => section.name);
}

/**
 * BR-A1: an edit may not take away a class-section pair that students are
 * enrolled in, Subject Assign, the class or exam routine, an exam assign or
 * a homework uses, in any session.
 * Moving the setup to another class takes away all of its class's pairs;
 * unticking a section takes away that pair. Students are named first, then
 * Subject Assign (the routine follows it, so it is rarely the one left).
 */
async function pairsInUse(
  db: Db,
  editing: ClassSetupEditing,
  values: ClassSetupValues,
): Promise<FieldErrors | null> {
  if (values.classId !== editing.classId) {
    const [enrolled, used, scheduled, examined, assigned, homework] =
      await Promise.all([
        db.studentEnrollment.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
        db.subjectAssign.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
        db.classRoutine.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
        db.examRoutine.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
        db.examAssign.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
        db.homework.findFirst({
          where: { classId: editing.classId },
          select: { id: true },
        }),
      ]);
    if (enrolled) return { classId: CLASS_SETUP_MESSAGES.classHasStudents };
    if (used) return { classId: CLASS_SETUP_MESSAGES.classInUse };
    if (scheduled) return { classId: CLASS_SETUP_MESSAGES.classInRoutine };
    if (examined) return { classId: CLASS_SETUP_MESSAGES.classInExamRoutine };
    if (assigned) return { classId: CLASS_SETUP_MESSAGES.classInExamAssign };
    return homework ? { classId: CLASS_SETUP_MESSAGES.classInHomework } : null;
  }
  const removed = editing.sectionIds.filter(
    (sectionId) => !values.sectionIds.includes(sectionId),
  );
  if (removed.length === 0) return null;
  const withStudents = await db.section.findMany({
    where: {
      id: { in: removed },
      enrollments: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  if (withStudents.length > 0) {
    return {
      sectionIds: sectionsWithStudentsMessage(
        withStudents.map((section) => section.name),
      ),
    };
  }
  const used = await db.section.findMany({
    where: {
      id: { in: removed },
      subjectAssigns: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  if (used.length > 0) {
    return {
      sectionIds: sectionsInUseMessage(used.map((section) => section.name)),
    };
  }
  const scheduled = await db.section.findMany({
    where: {
      id: { in: removed },
      classRoutines: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  if (scheduled.length > 0) {
    return {
      sectionIds: sectionsInUseMessage(
        scheduled.map((section) => section.name),
        "the class routine",
      ),
    };
  }
  const examined = await db.section.findMany({
    where: {
      id: { in: removed },
      examRoutines: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  if (examined.length > 0) {
    return {
      sectionIds: sectionsInUseMessage(
        examined.map((section) => section.name),
        "the exam routine",
      ),
    };
  }
  const assigned = await db.section.findMany({
    where: {
      id: { in: removed },
      examAssigns: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  if (assigned.length > 0) {
    return {
      sectionIds: sectionsInUseMessage(
        assigned.map((section) => section.name),
        "exam assigns",
      ),
    };
  }
  const withHomework = await db.section.findMany({
    where: {
      id: { in: removed },
      homeworks: { some: { classId: editing.classId } },
    },
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return withHomework.length > 0
    ? {
        sectionIds: sectionsInUseMessage(
          withHomework.map((section) => section.name),
          "homework",
        ),
      }
    : null;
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
