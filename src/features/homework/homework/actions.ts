"use server";

// A-26/A-27 Homework: admins and teachers alike (OQ-10; OQ-2 through
// homeworkScope). Each action checks the role, validates with the form's
// schema, checks the choices against the database inside the save's
// transaction, and writes in one transaction. The document is stored on
// disk first and removed again if the transaction fails; a replaced or
// removed document goes after the commit.
//
// A homework with submissions keeps its class, section, subject, type,
// marks and questions (homeworkLockViolated). The save locks the homework
// row (SELECT … FOR UPDATE) before it reads anything: a student's
// submission (its foreign key locks the homework row too) then waits for
// this save, or this save sees it, so a lock can't be slipped past. A
// refused save writes nothing.
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { fieldRefused, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { HOMEWORK_FILE_LIMIT } from "@/lib/file-type";
import { fromIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  checkDocument,
  createFileRow,
  removeStoredFiles,
  storeFiles,
  type StoredFile,
} from "@/lib/uploads";
import { HOMEWORK_NOUNS, HOMEWORK_PATH } from "../entities";
import { refreshHomeworkPages } from "../revalidate";
import { HOMEWORK_MESSAGES, homeworkLockViolated, quizMarks } from "../rules";
import { homeworkScope } from "./queries";
import {
  homeworkInputFrom,
  homeworkSchema,
  type HomeworkValues,
} from "./schemas";

const H = HOMEWORK_MESSAGES;
const m = recordMessages(HOMEWORK_NOUNS);

type Db = Prisma.TransactionClient;
type Saved = ActionResult<{ id: number }>;
type Refused = ActionResult<never>;
type StoredFileRef = { id: number; storageKey: string };

function refused(field: string, message: string): Refused {
  return fieldRefused(m, field, message);
}

type ReadForm =
  | { ok: true; values: HomeworkValues; document: StoredFile | null }
  | { ok: false; result: Refused };

/**
 * The form's values, checked by the schema, and its document, read and
 * checked again by its whole content (BR-G5), then stored on disk (the
 * caller removes it if the save fails).
 */
async function readForm(formData: unknown): Promise<ReadForm> {
  if (!(formData instanceof FormData)) {
    return { ok: false, result: { ok: false, error: m.saveFailed } };
  }
  const parsed = await homeworkSchema.safeParseAsync(
    homeworkInputFrom(formData),
  );
  if (!parsed.success) {
    return { ok: false, result: invalid(m, parsed.error) };
  }
  const values = parsed.data;
  if (!values.document) return { ok: true, values, document: null };
  const checked = await checkDocument(values.document, HOMEWORK_FILE_LIMIT);
  if (!checked.ok) {
    return { ok: false, result: refused("document", checked.error) };
  }
  const [stored] = await storeFiles([checked.file]);
  return { ok: true, values, document: stored ?? null };
}

/** What the homework already uses: kept even if no longer on offer. */
type Kept = {
  classId: number;
  sectionId: number;
  subjectId: number;
  questionIds: readonly number[];
};

/**
 * Checks the chosen class-section, subject and questions against the
 * database and works out the marks: a Documents homework's as typed, a
 * Quiz's as its questions' sum. What the homework already has (`kept`,
 * on edit) stays allowed even if it is no longer active.
 */
async function checkChoices(
  db: Db,
  sessionId: number,
  values: HomeworkValues,
  kept: Kept | null,
): Promise<{ ok: true; marks: string } | { ok: false; result: Refused }> {
  const samePair =
    kept !== null &&
    kept.classId === values.classId &&
    kept.sectionId === values.sectionId;
  if (!samePair) {
    // BR-A1: an active class with an active Class Setup that links the
    // active section.
    const schoolClass = await db.schoolClass.findUnique({
      where: { id: values.classId },
      select: {
        status: true,
        classSetup: {
          select: {
            status: true,
            sections: {
              where: {
                sectionId: values.sectionId,
                section: { status: "ACTIVE" },
              },
              select: { sectionId: true },
            },
          },
        },
      },
    });
    if (schoolClass?.status !== "ACTIVE") {
      return { ok: false, result: refused("classId", H.classGone) };
    }
    const setup = schoolClass.classSetup;
    if (setup?.status !== "ACTIVE" || setup.sections.length === 0) {
      return { ok: false, result: refused("sectionId", H.sectionGone) };
    }
  }

  if (!(samePair && kept.subjectId === values.subjectId)) {
    const assigned = await db.subjectAssign.findFirst({
      where: {
        sessionId,
        classId: values.classId,
        sectionId: values.sectionId,
        status: "ACTIVE",
        items: {
          some: { subjectId: values.subjectId, subject: { status: "ACTIVE" } },
        },
      },
      select: { id: true },
    });
    if (!assigned) {
      const [subject, schoolClass, section] = await Promise.all([
        db.subject.findUnique({
          where: { id: values.subjectId },
          select: { name: true },
        }),
        db.schoolClass.findUnique({
          where: { id: values.classId },
          select: { name: true },
        }),
        db.section.findUnique({
          where: { id: values.sectionId },
          select: { name: true },
        }),
      ]);
      const message =
        subject && schoolClass && section
          ? H.subjectNotAssigned(
              subject.name,
              classSectionName(schoolClass.name, section.name),
            )
          : H.subjectRequired;
      return { ok: false, result: refused("subjectId", message) };
    }
  }

  if (values.type === "DOCUMENTS") {
    // The schema checked the typed marks ("12.50").
    return { ok: true, marks: values.marks ?? "0" };
  }
  const keptIds = new Set(kept?.questionIds ?? []);
  const questions = await db.question.findMany({
    where: { id: { in: values.questionIds } },
    select: {
      id: true,
      mark: true,
      status: true,
      questionGroup: { select: { status: true } },
    },
  });
  const usable = questions.filter(
    (question) =>
      keptIds.has(question.id) ||
      (question.status === "ACTIVE" &&
        question.questionGroup.status === "ACTIVE"),
  );
  if (usable.length !== values.questionIds.length) {
    return { ok: false, result: refused("questionIds", H.questionGone) };
  }
  return { ok: true, marks: quizMarks(usable).toFixed(2) };
}

/** The fields every save writes, as the database stores them. */
function homeworkData(values: HomeworkValues, marks: string) {
  return {
    classId: values.classId,
    sectionId: values.sectionId,
    subjectId: values.subjectId,
    type: values.type,
    marks,
    status: values.status,
    date: fromIsoDate(values.date),
    submissionDate: fromIsoDate(values.submissionDate),
    description: values.description,
  };
}

/** The questions in the order they were ticked. */
function questionLinks(values: HomeworkValues) {
  return values.questionIds.map((questionId, index) => ({
    questionId,
    sortOrder: index + 1,
  }));
}

export async function createHomework(formData: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };

  let document: StoredFile | null = null;
  try {
    const form = await readForm(formData);
    if (!form.ok) return form.result;
    const { values } = form;
    document = form.document;
    const stored = document;
    const result = await prisma.$transaction(async (tx): Promise<Saved> => {
      const checked = await checkChoices(tx, session.id, values, null);
      if (!checked.ok) return checked.result;
      const documentFileId = stored
        ? await createFileRow(tx, stored, user.id)
        : null;
      const homework = await tx.homework.create({
        data: {
          ...homeworkData(values, checked.marks),
          sessionId: session.id,
          documentFileId,
          createdById: user.id,
          updatedById: user.id,
          questions: { create: questionLinks(values) },
        },
        select: { id: true },
      });
      return { ok: true, data: { id: homework.id } };
    });
    if (!result.ok) {
      await removeStoredFiles(document ? [document] : []);
      return result;
    }
    refreshHomeworkPages();
    return result;
  } catch (error) {
    await removeStoredFiles(document ? [document] : []);
    // A class, section, subject or question deleted meanwhile.
    if (prismaCode(error) === "P2003") {
      return {
        ok: false,
        error: m.checkFields,
        fieldErrors: { questionIds: H.questionGone },
      };
    }
    logActionError("create homework", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateHomework(
  id: unknown,
  formData: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const homeworkId = recordIdSchema.safeParse(id);
  if (!homeworkId.success) return { ok: false, error: m.saveFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const path = HOMEWORK_PATH[user.role];
  const where = {
    id: homeworkId.data,
    sessionId: session.id,
    ...homeworkScope(user.role),
  };

  let document: StoredFile | null = null;
  let replaced: StoredFileRef | null = null;
  try {
    const form = await readForm(formData);
    if (!form.ok) return form.result;
    const { values } = form;
    document = form.document;
    const stored = document;
    const result = await prisma.$transaction(
      async (tx): Promise<Saved | "gone"> => {
        // Locked first (see the top of the file); by id only: the scoped
        // read below decides whether this editor may change it.
        await tx.$queryRaw`SELECT id FROM homework WHERE id = ${homeworkId.data} FOR UPDATE`;
        const current = await tx.homework.findFirst({
          where,
          select: {
            classId: true,
            sectionId: true,
            subjectId: true,
            type: true,
            marks: true,
            documentFile: { select: { id: true, storageKey: true } },
            questions: { select: { questionId: true } },
            _count: { select: { submissions: true } },
          },
        });
        if (!current) return "gone";
        const kept: Kept = {
          classId: current.classId,
          sectionId: current.sectionId,
          subjectId: current.subjectId,
          questionIds: current.questions.map((link) => link.questionId),
        };
        const locked = current._count.submissions > 0;
        const checked = await checkChoices(tx, session.id, values, kept);
        if (!checked.ok) {
          // A locked homework that keeps its choices passes these checks.
          return locked
            ? { ok: false, error: H.locked, code: "STALE" }
            : checked.result;
        }
        if (
          locked &&
          homeworkLockViolated(
            { ...kept, type: current.type, marks: current.marks },
            { ...values, marks: checked.marks },
          )
        ) {
          return { ok: false, error: H.locked, code: "STALE" };
        }

        const newFileId = stored
          ? await createFileRow(tx, stored, user.id)
          : null;
        const dropOld =
          current.documentFile !== null &&
          (stored !== null || values.removeDocument);
        const data = homeworkData(values, checked.marks);
        await tx.homework.update({
          where: { id: homeworkId.data },
          data: {
            updatedById: user.id,
            ...(locked
              ? {
                  status: data.status,
                  date: data.date,
                  submissionDate: data.submissionDate,
                  description: data.description,
                }
              : data),
            ...(stored ? { documentFileId: newFileId } : {}),
            ...(!stored && values.removeDocument
              ? { documentFileId: null }
              : {}),
          },
        });
        if (!locked) {
          await tx.homeworkQuestion.deleteMany({
            where: { homeworkId: homeworkId.data },
          });
          await tx.homeworkQuestion.createMany({
            data: questionLinks(values).map((link) => ({
              ...link,
              homeworkId: homeworkId.data,
            })),
          });
        }
        if (dropOld && current.documentFile) {
          await tx.uploadedFile.delete({
            where: { id: current.documentFile.id },
          });
          replaced = current.documentFile;
        }
        return { ok: true, data: { id: homeworkId.data } };
      },
    );
    if (result === "gone") {
      await removeStoredFiles(document ? [document] : []);
      return gone(m, path);
    }
    if (!result.ok) {
      await removeStoredFiles(document ? [document] : []);
      replaced = null;
      return result;
    }
    // Committed: the replaced document is no longer used.
    if (replaced) await removeStoredFiles([replaced]);
    refreshHomeworkPages();
    return result;
  } catch (error) {
    await removeStoredFiles(document ? [document] : []);
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, path);
    if (code === "P2003") {
      return {
        ok: false,
        error: m.checkFields,
        fieldErrors: { questionIds: H.questionGone },
      };
    }
    logActionError("update homework", error);
    return { ok: false, error: m.saveFailed };
  }
}

/**
 * Deletes a homework with no submissions: its questions, the homework and
 * its document's file row in one transaction, the file on disk after the
 * commit. With submissions it stays (checked first, and the foreign key
 * homework_submission.homework_id, Restrict, refuses it too: P2003).
 */
export async function deleteHomework(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher");
  const homeworkId = recordIdSchema.safeParse(id);
  if (!homeworkId.success) return { ok: false, error: m.deleteFailed };
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  const path = HOMEWORK_PATH[user.role];
  const hasSubmissions: ActionResult = {
    ok: false,
    error: H.hasSubmissions,
    code: "IN_USE",
  };

  let removed: StoredFileRef | null | "gone" | "in-use";
  try {
    removed = await prisma.$transaction(async (tx) => {
      const homework = await tx.homework.findFirst({
        where: {
          id: homeworkId.data,
          sessionId: session.id,
          ...homeworkScope(user.role),
        },
        select: {
          documentFile: { select: { id: true, storageKey: true } },
          _count: { select: { submissions: true } },
        },
      });
      if (!homework) return "gone";
      if (homework._count.submissions > 0) return "in-use";
      await tx.homeworkQuestion.deleteMany({
        where: { homeworkId: homeworkId.data },
      });
      await tx.homework.delete({ where: { id: homeworkId.data } });
      if (homework.documentFile) {
        await tx.uploadedFile.delete({
          where: { id: homework.documentFile.id },
        });
      }
      return homework.documentFile;
    });
  } catch (error) {
    const code = prismaCode(error);
    if (code === "P2025") return gone(m, path);
    if (code === "P2003") return hasSubmissions;
    logActionError("delete homework", error);
    return { ok: false, error: m.deleteFailed };
  }

  if (removed === "gone") return gone(m, path);
  if (removed === "in-use") return hasSubmissions;
  if (removed) await removeStoredFiles([removed]);
  refreshHomeworkPages();
  return { ok: true };
}
