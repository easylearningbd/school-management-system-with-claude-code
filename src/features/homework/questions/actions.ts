"use server";

// A-29/A-30 questions: admins and teachers alike (OQ-11). Each action checks
// the role first and validates with the form's schema. A question used in
// homework keeps everything but its status (questionLockViolated): the
// check runs inside the save's transaction, so a homework that starts using
// it meanwhile can't slip past. An unused question's options are replaced
// together with it, in one transaction.
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/action-result";
import { deleteRecord, gone, invalid, prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema, recordMessages } from "@/lib/record";
import {
  HOMEWORK_PATH,
  type HomeworkEditorRole,
  QUESTION_NOUNS,
  QUESTION_PATH,
} from "../entities";
import {
  optionsToStore,
  QUESTION_MESSAGES,
  questionLockViolated,
} from "../rules";
import { QUESTION_IN_USE } from "./in-use";
import { questionSchema, type QuestionValues } from "./schemas";

const Q = QUESTION_MESSAGES;
const m = recordMessages(QUESTION_NOUNS);

type Db = Prisma.TransactionClient;
type Saved = ActionResult<{ id: number }>;

/** Both areas' question pages, and the homework pages that offer them. */
function refreshQuestions(): void {
  revalidatePath(HOMEWORK_PATH.admin, "layout");
  revalidatePath(HOMEWORK_PATH.teacher, "layout");
}

/** Why the chosen group can't be used, or null: it must be Active. */
async function groupRefused(
  db: Db,
  groupId: number,
): Promise<ActionResult<never> | null> {
  const group = await db.questionGroup.findUnique({
    where: { id: groupId },
    select: { status: true },
  });
  return group?.status === "ACTIVE"
    ? null
    : {
        ok: false,
        error: m.checkFields,
        fieldErrors: { questionGroupId: Q.groupGone },
      };
}

function questionData(values: QuestionValues) {
  return {
    type: values.type,
    questionGroupId: values.questionGroupId,
    status: values.status,
    mark: values.mark,
    questionText: values.questionText,
  };
}

export async function createQuestion(input: unknown): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx): Promise<Saved> => {
      const refused = await groupRefused(tx, values.questionGroupId);
      if (refused) return refused;
      const question = await tx.question.create({
        data: {
          ...questionData(values),
          createdById: user.id,
          options: { create: optionsToStore(values) },
        },
        select: { id: true },
      });
      return { ok: true, data: { id: question.id } };
    });
    if (result.ok) refreshQuestions();
    return result;
  } catch (error) {
    // A group deleted between the check and the insert.
    if (prismaCode(error) === "P2003") {
      return {
        ok: false,
        error: m.checkFields,
        fieldErrors: { questionGroupId: Q.groupGone },
      };
    }
    logActionError("create question", error);
    return { ok: false, error: m.saveFailed };
  }
}

export async function updateQuestion(
  id: unknown,
  input: unknown,
): Promise<Saved> {
  const { user } = await requireRole("admin", "teacher");
  const questionId = recordIdSchema.safeParse(id);
  if (!questionId.success) return { ok: false, error: m.saveFailed };
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return invalid(m, parsed.error);
  const values = parsed.data;
  const path = QUESTION_PATH[user.role];

  try {
    const result = await prisma.$transaction(
      async (tx): Promise<Saved | "gone"> => {
        const current = await tx.question.findUnique({
          where: { id: questionId.data },
          select: {
            type: true,
            questionGroupId: true,
            mark: true,
            questionText: true,
            options: {
              orderBy: { sortOrder: "asc" },
              select: { optionText: true, isCorrect: true },
            },
            _count: { select: { homeworkQuestions: true, answers: true } },
          },
        });
        if (!current) return "gone";
        const used =
          current._count.homeworkQuestions > 0 || current._count.answers > 0;
        if (used) {
          // Only the status may change; the rest must be as saved.
          if (
            questionLockViolated(
              { ...current, mark: current.mark.toFixed(2) },
              { ...values, options: optionsToStore(values) },
            )
          ) {
            return { ok: false, error: Q.locked, code: "STALE" };
          }
          await tx.question.update({
            where: { id: questionId.data },
            data: { status: values.status },
          });
          return { ok: true, data: { id: questionId.data } };
        }
        // A group that stays may be Inactive now; a new one must be Active.
        if (values.questionGroupId !== current.questionGroupId) {
          const refused = await groupRefused(tx, values.questionGroupId);
          if (refused) return refused;
        }
        await tx.questionOption.deleteMany({
          where: { questionId: questionId.data },
        });
        await tx.question.update({
          where: { id: questionId.data },
          data: {
            ...questionData(values),
            options: { create: optionsToStore(values) },
          },
        });
        return { ok: true, data: { id: questionId.data } };
      },
    );
    if (result === "gone") return gone(m, path);
    if (result.ok) refreshQuestions();
    return result;
  } catch (error) {
    // A homework started using the question (its options are answered, or
    // the group went away) between the check and the write.
    if (prismaCode(error) === "P2003") {
      return { ok: false, error: Q.locked, code: "STALE" };
    }
    if (prismaCode(error) === "P2025") return gone(m, path);
    logActionError("update question", error);
    return { ok: false, error: m.saveFailed };
  }
}

/** Deletes an unused question with its options (BR-G3: QUESTION_IN_USE). */
export async function deleteQuestion(id: unknown): Promise<ActionResult> {
  const { user } = await requireRole("admin", "teacher");
  const result = await deleteRecord(
    {
      nouns: QUESTION_NOUNS,
      messages: m,
      path: QUESTION_PATH[user.role satisfies HomeworkEditorRole],
      inUse: QUESTION_IN_USE,
      remove: (ids) =>
        prisma.$transaction(async (tx) => {
          await tx.questionOption.deleteMany({
            where: { questionId: { in: ids } },
          });
          return tx.question.deleteMany({ where: { id: { in: ids } } });
        }),
    },
    id,
  );
  if (result.ok) refreshQuestions();
  return result;
}
