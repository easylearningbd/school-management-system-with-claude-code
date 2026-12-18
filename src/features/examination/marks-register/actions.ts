"use server";

// A-23/A-24, T-08/T-09 Marks Register: admins and teachers alike (OQ-3;
// every class until OQ-2, teacherMarksScope). Each action checks the role
// first, validates with the form's schema, reads the working session (BR-G4,
// never from the client), applies the rules (rules.ts) to what it reads in
// its transaction and writes there. One register per exam assign: a second
// create answers EXISTS with the first one's id (also after a race, P2002).
// An update must come from the register as last saved (updated_at), or it
// is refused: never a silent overwrite. Totals are computed here, in
// Decimal; the client never sends one.
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { selectedId } from "@/features/routines/class-routine/schemas";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  EXAM_ASSIGN_NOUNS,
  EXAMINATION_PATH,
  MARKS_REGISTER_NOUNS,
  MARKS_REGISTER_PATH,
  type MarksEditorRole,
} from "../entities";
import {
  ASSIGN_SELECT,
  assignScope,
  classStudents,
  ENTRY_SELECT,
  gridOf,
  type AssignForGrid,
  type Choice,
  type MarksGrid,
} from "./queries";
import {
  checkGrid,
  entriesToSave,
  gridMessage,
  MARKS_REGISTER_MESSAGES,
  obtainedOfLabel,
  partsMatch,
  registerLabel,
  studentsMatch,
  type EntryToSave,
  type GridPart,
  type GridRowInput,
} from "./rules";
import {
  createMarksRegisterSchema,
  marksFieldErrors,
  updateMarksRegisterSchema,
} from "./schemas";

const M = MARKS_REGISTER_MESSAGES;
const m = recordMessages(MARKS_REGISTER_NOUNS);
const assignMessages = recordMessages(EXAM_ASSIGN_NOUNS);

type Db = Prisma.TransactionClient;

/** The signed-in editor's role and the working session, or a refusal. */
async function editor(): Promise<
  | { ok: true; role: MarksEditorRole; sessionId: number }
  | { ok: false; error: string }
> {
  const { user } = await requireRole("admin", "teacher");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  return { ok: true, role: user.role, sessionId: session.id };
}

function revalidateMarks(): void {
  revalidatePath(MARKS_REGISTER_PATH.admin);
  revalidatePath(MARKS_REGISTER_PATH.teacher);
  // The Exam Assign pages lock an assign with marks.
  revalidatePath(EXAMINATION_PATH.examAssign);
}

// ---------------------------------------------------------------- Choices

const pairSchema = z.object({
  classId: selectedId(M.classRequired),
  sectionId: selectedId(M.sectionRequired),
});

/** The exam types with exam assigns for the class-section this session. */
export async function getMarksExamTypes(
  input: unknown,
): Promise<ActionResult<{ examTypes: Choice[] }>> {
  const who = await editor();
  if (!who.ok) return who;
  const parsed = pairSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: M.sectionRequired };
  try {
    const examTypes = await prisma.examType.findMany({
      where: {
        examAssigns: {
          some: {
            sessionId: who.sessionId,
            ...parsed.data,
            ...assignScope(who.role),
          },
        },
      },
      orderBy: { id: "asc" },
      select: { id: true, name: true, status: true },
    });
    return {
      ok: true,
      data: {
        examTypes: examTypes.map((type) => ({
          id: type.id,
          label: choiceLabel(type.name, type.status),
        })),
      },
    };
  } catch (error) {
    logActionError("load marks exam types", error);
    return { ok: false, error: M.loadFailed };
  }
}

/** A subject choice: its value is the exam assign, and the register if any. */
export type MarksSubjectChoice = Choice & { registerId: number | null };

/** The subjects with an exam assign for class + section + exam type, by name. */
export async function getMarksSubjects(
  input: unknown,
): Promise<ActionResult<{ subjects: MarksSubjectChoice[] }>> {
  const who = await editor();
  if (!who.ok) return who;
  const parsed = pairSchema
    .extend({ examTypeId: selectedId(M.examTypeRequired) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: M.examTypeRequired };
  try {
    const assigns = await prisma.examAssign.findMany({
      where: {
        sessionId: who.sessionId,
        ...parsed.data,
        ...assignScope(who.role),
      },
      select: {
        id: true,
        subject: { select: { name: true, status: true } },
        marksRegister: { select: { id: true } },
      },
    });
    const subjects = assigns
      .map((assign) => ({
        id: assign.id,
        label: choiceLabel(assign.subject.name, assign.subject.status),
        registerId: assign.marksRegister?.id ?? null,
      }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
    return { ok: true, data: { subjects } };
  } catch (error) {
    logActionError("load marks subjects", error);
    return { ok: false, error: M.loadFailed };
  }
}

/** The Add page's grid, or the register the assign has already. */
export type MarksGridResult =
  | { kind: "grid"; grid: MarksGrid }
  | { kind: "exists"; registerId: number; subjectName: string };

export async function getMarksGrid(
  examAssignId: unknown,
): Promise<ActionResult<MarksGridResult>> {
  const who = await editor();
  if (!who.ok) return who;
  const id = recordIdSchema.safeParse(examAssignId);
  if (!id.success) return { ok: false, error: M.subjectRequired };
  try {
    const assign = await prisma.examAssign.findFirst({
      where: {
        id: id.data,
        sessionId: who.sessionId,
        ...assignScope(who.role),
      },
      select: { ...ASSIGN_SELECT, marksRegister: { select: { id: true } } },
    });
    if (!assign) {
      return { ok: false, error: assignMessages.notFound, code: "NOT_FOUND" };
    }
    if (assign.marksRegister) {
      return {
        ok: true,
        data: {
          kind: "exists",
          registerId: assign.marksRegister.id,
          subjectName: assign.subject.name,
        },
      };
    }
    const students = await classStudents(prisma, assign);
    return {
      ok: true,
      data: { kind: "grid", grid: gridOf(assign, students, []) },
    };
  } catch (error) {
    logActionError("load marks grid", error);
    return { ok: false, error: M.loadFailed };
  }
}

// ---------------------------------------------------------------- View

/** One student's line of the View modal (Marks Register View.png). */
export type MarksViewRow = {
  studentId: number;
  name: string;
  state: "entered" | "absent" | "none";
  /** "77 / 100"; "0 / 100" when Absent; "-" when not entered. */
  total: string;
  parts: { title: string; mark: string }[];
};

export type MarksView = { title: string; rows: MarksViewRow[] };

/**
 * Every student of the register, by name: those with an entry, and those in
 * the class without one ("Not entered").
 */
export async function getMarksRegisterView(
  id: unknown,
): Promise<ActionResult<MarksView>> {
  const who = await editor();
  if (!who.ok) return who;
  const registerId = recordIdSchema.safeParse(id);
  if (!registerId.success) return { ok: false, error: m.notFound };
  try {
    const register = await prisma.marksRegister.findFirst({
      where: {
        id: registerId.data,
        sessionId: who.sessionId,
        examAssign: assignScope(who.role),
      },
      select: {
        examAssign: { select: ASSIGN_SELECT },
        entries: { select: ENTRY_SELECT },
      },
    });
    if (!register) return { ok: false, error: m.notFound, code: "NOT_FOUND" };
    const assign = register.examAssign;
    const grid = gridOf(
      assign,
      await classStudents(prisma, assign),
      register.entries,
    );
    const entryOf = new Map(register.entries.map((e) => [e.studentId, e]));
    const full = assign.totalMark.toFixed(2);
    const rows = grid.rows.map((row): MarksViewRow => {
      const entry = entryOf.get(row.studentId);
      const name = row.name;
      if (!entry) {
        return {
          studentId: row.studentId,
          name,
          state: "none",
          total: "-",
          parts: [],
        };
      }
      return {
        studentId: row.studentId,
        name,
        state: entry.isAbsent ? "absent" : "entered",
        total: obtainedOfLabel(entry.obtainedTotal.toFixed(2), full),
        parts: entry.isAbsent
          ? []
          : grid.parts.map((part, index) => ({
              title: part.title,
              mark: row.marks[index] ?? "",
            })),
      };
    });
    return { ok: true, data: { title: registerLabel(namesOf(assign)), rows } };
  } catch (error) {
    logActionError("load marks register", error);
    return { ok: false, error: M.loadFailed };
  }
}

// ---------------------------------------------------------------- Save

/** Why a save was refused before anything was written. */
type Refusal =
  | { kind: "gone" }
  | { kind: "assignGone" }
  | { kind: "exists"; registerId: number; subjectName: string }
  | { kind: "changed" }
  | { kind: "stale" }
  | { kind: "invalid"; error: string; fieldErrors: FieldErrors };

export async function createMarksRegister(
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  const who = await editor();
  if (!who.ok) return who;
  const parsed = createMarksRegisterSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { examAssignId, rows, ...choices } = parsed.data;
  const where: Prisma.ExamAssignWhereInput = {
    id: examAssignId,
    sessionId: who.sessionId,
    ...assignScope(who.role),
  };

  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<Refusal | { kind: "created"; id: number }> => {
        const assign = await tx.examAssign.findFirst({
          where,
          select: { ...ASSIGN_SELECT, marksRegister: { select: { id: true } } },
        });
        if (!assign) return { kind: "assignGone" };
        if (assign.marksRegister) {
          return {
            kind: "exists",
            registerId: assign.marksRegister.id,
            subjectName: assign.subject.name,
          };
        }
        // The four choices must be the assign's (a tampered request isn't).
        if (
          assign.classId !== choices.classId ||
          assign.sectionId !== choices.sectionId ||
          assign.examTypeId !== choices.examTypeId
        ) {
          return { kind: "changed" };
        }
        const students = await classStudents(tx, assign);
        const planned = plan(
          rows,
          assign,
          students.map((s) => s.id),
        );
        if ("kind" in planned) return planned;
        const register = await tx.marksRegister.create({
          data: { sessionId: assign.sessionId, examAssignId: assign.id },
          select: { id: true },
        });
        await writeEntries(tx, register.id, planned.entries);
        return { kind: "created", id: register.id };
      },
    );
    if (outcome.kind !== "created") return refused(outcome);
    revalidateMarks();
    return { ok: true, data: { id: outcome.id } };
  } catch (error) {
    // Another save made this assign's register meanwhile (the unique index).
    if (prismaCode(error) === "P2002") {
      try {
        const existing = await prisma.examAssign.findFirst({
          where,
          select: {
            subject: { select: { name: true } },
            marksRegister: { select: { id: true } },
          },
        });
        if (existing?.marksRegister) {
          return refused({
            kind: "exists",
            registerId: existing.marksRegister.id,
            subjectName: existing.subject.name,
          });
        }
      } catch (recheckError) {
        logActionError("create marks register", recheckError);
        return { ok: false, error: m.saveFailed };
      }
    }
    if (prismaCode(error) === "P2003") return refused({ kind: "changed" });
    logActionError("create marks register", error);
    return { ok: false, error: m.saveFailed };
  }
}

/**
 * Replaces the register's entries with the grid's, if the register is still
 * as the form loaded it (updated_at); otherwise nothing is saved.
 */
export async function updateMarksRegister(
  id: unknown,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  const who = await editor();
  if (!who.ok) return who;
  const registerId = recordIdSchema.safeParse(id);
  if (!registerId.success) return { ok: false, error: m.saveFailed };
  const parsed = updateMarksRegisterSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { rows } = parsed.data;
  const loadedAt = new Date(parsed.data.updatedAt);
  if (Number.isNaN(loadedAt.getTime())) return refused({ kind: "stale" });

  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<Refusal | { kind: "saved" }> => {
        const register = await tx.marksRegister.findFirst({
          where: {
            id: registerId.data,
            sessionId: who.sessionId,
            examAssign: assignScope(who.role),
          },
          select: {
            id: true,
            updatedAt: true,
            examAssign: { select: ASSIGN_SELECT },
            entries: { select: { studentId: true } },
          },
        });
        if (!register) return { kind: "gone" };
        if (register.updatedAt.getTime() !== loadedAt.getTime()) {
          return { kind: "stale" };
        }
        const inClass = await classStudents(tx, register.examAssign);
        const planned = plan(rows, register.examAssign, [
          ...inClass.map((student) => student.id),
          ...register.entries.map((entry) => entry.studentId),
        ]);
        if ("kind" in planned) return planned;
        // The last word on two editors: only the save that still finds the
        // loaded updated_at moves it on (the row is locked until commit).
        const next = new Date(
          Math.max(Date.now(), register.updatedAt.getTime() + 1),
        );
        const touched = await tx.marksRegister.updateMany({
          where: { id: register.id, updatedAt: register.updatedAt },
          data: { updatedAt: next },
        });
        if (touched.count !== 1) return { kind: "stale" };
        await tx.marksRegisterEntryPart.deleteMany({
          where: { entry: { marksRegisterId: register.id } },
        });
        await tx.marksRegisterEntry.deleteMany({
          where: { marksRegisterId: register.id },
        });
        await writeEntries(tx, register.id, planned.entries);
        return { kind: "saved" };
      },
    );
    if (outcome.kind !== "saved") return refused(outcome);
    revalidateMarks();
    return { ok: true, data: { id: registerId.data } };
  } catch (error) {
    if (prismaCode(error) === "P2025") return refused({ kind: "gone" });
    if (prismaCode(error) === "P2003") return refused({ kind: "changed" });
    logActionError("update marks register", error);
    return { ok: false, error: m.saveFailed };
  }
}

/** Deletes a register, its entries and their marks, in one transaction. */
export async function deleteMarksRegister(id: unknown): Promise<ActionResult> {
  const who = await editor();
  if (!who.ok) return who;
  const registerId = recordIdSchema.safeParse(id);
  if (!registerId.success) return { ok: false, error: m.deleteFailed };

  try {
    const deleted = await prisma.$transaction(async (tx) => {
      const register = await tx.marksRegister.findFirst({
        where: {
          id: registerId.data,
          sessionId: who.sessionId,
          examAssign: assignScope(who.role),
        },
        select: { id: true },
      });
      if (!register) return false;
      await tx.marksRegisterEntryPart.deleteMany({
        where: { entry: { marksRegisterId: register.id } },
      });
      await tx.marksRegisterEntry.deleteMany({
        where: { marksRegisterId: register.id },
      });
      await tx.marksRegister.delete({ where: { id: register.id } });
      return true;
    });
    if (!deleted) return refused({ kind: "gone" });
    revalidateMarks();
    return { ok: true };
  } catch (error) {
    if (prismaCode(error) === "P2025") return refused({ kind: "gone" });
    logActionError("delete marks register", error);
    return { ok: false, error: m.deleteFailed };
  }
}

// ---------------------------------------------------------------- Helpers

function namesOf(assign: AssignForGrid) {
  return {
    examTypeName: assign.examType.name,
    className: assign.class.name,
    sectionName: assign.section.name,
    subjectName: assign.subject.name,
  };
}

/**
 * The grid's checks against the assign as saved: the students and parts
 * must be the grid's, each row complete, Absent or blank, one entered at
 * least. The entries to write, or why not.
 */
function plan(
  rows: readonly GridRowInput[],
  assign: AssignForGrid,
  allowedStudentIds: readonly number[],
): Refusal | { entries: EntryToSave[] } {
  const parts: GridPart[] = assign.parts.map((part) => ({
    id: part.id,
    title: part.title,
    mark: part.mark.toFixed(2),
  }));
  if (
    !partsMatch(rows, parts) ||
    !studentsMatch(rows, new Set(allowedStudentIds))
  ) {
    return { kind: "changed" };
  }
  const check = checkGrid(rows, parts);
  const error = gridMessage(check);
  if (error) {
    return {
      kind: "invalid",
      error,
      fieldErrors: { ...check.fieldErrors, rows: error },
    };
  }
  return { entries: entriesToSave(rows, parts) };
}

/** The entries and their part marks: three statements whatever the count. */
async function writeEntries(
  tx: Db,
  registerId: number,
  entries: readonly EntryToSave[],
): Promise<void> {
  await tx.marksRegisterEntry.createMany({
    data: entries.map((entry) => ({
      marksRegisterId: registerId,
      studentId: entry.studentId,
      isAbsent: entry.isAbsent,
      obtainedTotal: entry.obtainedTotal,
    })),
  });
  const saved = await tx.marksRegisterEntry.findMany({
    where: { marksRegisterId: registerId },
    select: { id: true, studentId: true },
  });
  const idOf = new Map(saved.map((entry) => [entry.studentId, entry.id]));
  const parts = entries.flatMap((entry) =>
    entry.parts.map((part) => ({
      entryId: idOf.get(entry.studentId) ?? 0,
      examAssignPartId: part.examAssignPartId,
      mark: part.mark,
    })),
  );
  if (parts.length > 0)
    await tx.marksRegisterEntryPart.createMany({ data: parts });
}

function invalidInput(error: z.ZodError): ActionResult<never> {
  const fieldErrors = marksFieldErrors(error);
  return { ok: false, error: m.checkFields, fieldErrors };
}

function refused(refusal: Refusal): ActionResult<never> {
  switch (refusal.kind) {
    case "gone":
      revalidateMarks();
      return { ok: false, error: m.notFound, code: "NOT_FOUND" };
    case "assignGone":
      return { ok: false, error: assignMessages.notFound, code: "NOT_FOUND" };
    case "exists":
      return {
        ok: false,
        error: M.alreadyEntered(refusal.subjectName),
        code: "EXISTS",
        existingId: refusal.registerId,
      };
    case "changed":
      return { ok: false, error: M.gridChanged };
    case "stale":
      return { ok: false, error: M.stale, code: "STALE" };
    case "invalid":
      return {
        ok: false,
        error: refusal.error,
        fieldErrors: refusal.fieldErrors,
      };
  }
}
