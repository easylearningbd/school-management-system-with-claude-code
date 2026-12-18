// Reads for the question pages (A-29 Question List, A-30 Question Create /
// Edit), shared by admins and teachers (OQ-11). Callers check the role
// first. The question bank is not session-scoped.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { type HomeworkEditorRole, QUESTION_PATH } from "../entities";
import { markLabel, QUESTION_TEXT_MAX, QUESTION_TYPE_LABEL } from "../rules";
import { questionsInUse } from "./in-use";
import type { GroupChoice, QuestionForEdit, QuestionRow } from "./schemas";

/** ?q=: as typed, trimmed and cut to a question's length. */
function keyword(value: SearchParams[string]): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim().slice(0, QUESTION_TEXT_MAX);
}

/**
 * One page of questions, newest first. ?q= finds it in the question or its
 * group's name (the collation ignores case).
 */
export function listQuestions(
  role: HomeworkEditorRole,
  searchParams: SearchParams,
): Promise<ListPage<QuestionRow>> {
  const q = keyword(searchParams.q);
  const where: Prisma.QuestionWhereInput = q
    ? {
        OR: [
          { questionText: { contains: q } },
          { questionGroup: { name: { contains: q } } },
        ],
      }
    : {};
  return listPage(
    QUESTION_PATH[role],
    searchParams,
    () => prisma.question.count({ where }),
    async ({ skip, take }) => {
      const questions = await prisma.question.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          type: true,
          questionText: true,
          mark: true,
          status: true,
          questionGroup: { select: { name: true } },
        },
      });
      return questions.map((question) => ({
        id: question.id,
        groupName: question.questionGroup.name,
        typeLabel: QUESTION_TYPE_LABEL[question.type],
        questionText: question.questionText,
        mark: markLabel(question.mark.toFixed(2)),
        status: question.status,
      }));
    },
  );
}

/**
 * The groups the form offers: the Active ones, by name, and the question's
 * own group on its edit page even if that one is Inactive now.
 */
export function questionGroupChoices(
  currentGroupId: number | null = null,
): Promise<GroupChoice[]> {
  return prisma.questionGroup.findMany({
    where: {
      OR: [
        { status: "ACTIVE" },
        ...(currentGroupId === null ? [] : [{ id: currentGroupId }]),
      ],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/** The question an edit page opens, or null when there is none with this id. */
export async function getQuestionForEdit(
  id: number,
): Promise<QuestionForEdit | null> {
  const question = await prisma.question.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      questionGroupId: true,
      status: true,
      mark: true,
      questionText: true,
      options: {
        orderBy: { sortOrder: "asc" },
        select: { optionText: true, isCorrect: true },
      },
    },
  });
  if (!question) return null;
  const used = await questionsInUse([question.id]);
  return {
    ...question,
    mark: markLabel(question.mark.toFixed(2)),
    locked: used.length > 0,
  };
}
