// BR-G3 for a question group (A-28): its questions point at it. Their
// foreign key (onDelete: Restrict) refuses a delete too; this check says
// why first, and again after a P2003.
import "server-only";
import { prisma } from "@/lib/db";
import type { InUse } from "@/lib/crud";

export const QUESTION_GROUP_IN_USE: InUse = {
  find: async (ids) => {
    const rows = await prisma.question.findMany({
      where: { questionGroupId: { in: ids } },
      select: { questionGroupId: true },
      distinct: ["questionGroupId"],
    });
    return rows.map((row) => row.questionGroupId);
  },
  one: "This question group has questions and can't be deleted.",
  many: "Some selected question groups have questions. Nothing was deleted.",
};
