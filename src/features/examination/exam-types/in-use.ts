// BR-G3 for an exam type (A-18): exam routines and exam assigns (in any
// session) point at it. Their foreign keys (onDelete: Restrict) refuse a
// delete too; this check says why first, and again after a P2003.
import "server-only";
import { usedInExamRoutine } from "@/features/routines/exam-routine/in-use";
import type { InUse } from "@/lib/crud";
import { usedInExamAssign } from "../exam-assign/in-use";

export const EXAM_TYPE_IN_USE: InUse = {
  find: async (ids) => {
    const routines = await usedInExamRoutine("examTypeId", ids);
    const assigns = await usedInExamAssign("examTypeId", ids);
    return [...new Set([...routines, ...assigns])];
  },
  one: "This exam type is used by exam routines or exam assigns and can't be deleted.",
  many: "Some selected exam types are used by exam routines or exam assigns. Nothing was deleted.",
};
