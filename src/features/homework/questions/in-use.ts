// BR-G3 for a question (A-29): a homework that has it, or a student's answer
// to it. Their foreign keys (onDelete: Restrict) refuse a delete too; this
// check says why first, and again after a P2003. A used question also keeps
// everything but its status (actions.ts).
import "server-only";
import { prisma } from "@/lib/db";
import type { InUse } from "@/lib/crud";
import { QUESTION_MESSAGES } from "../rules";

/** The ids of these questions that a homework (or an answer) uses. */
export async function questionsInUse(
  ids: readonly number[],
): Promise<number[]> {
  const [inHomework, answered] = await Promise.all([
    prisma.homeworkQuestion.findMany({
      where: { questionId: { in: [...ids] } },
      select: { questionId: true },
      distinct: ["questionId"],
    }),
    prisma.homeworkAnswer.findMany({
      where: { questionId: { in: [...ids] } },
      select: { questionId: true },
      distinct: ["questionId"],
    }),
  ]);
  return [
    ...new Set([...inHomework, ...answered].map((row) => row.questionId)),
  ];
}

export const QUESTION_IN_USE: InUse = {
  find: questionsInUse,
  one: QUESTION_MESSAGES.inUse,
  many: "Some selected questions are used in homework. Nothing was deleted.",
};
