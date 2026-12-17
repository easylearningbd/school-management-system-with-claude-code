// The exam_type table, tied to its page and its nouns. The Prisma delegate
// fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import {
  EXAM_TYPE_NOUNS,
  EXAMINATION_PATH,
} from "@/features/examination/entities";
import { EXAM_TYPE_IN_USE } from "@/features/routines/exam-routine/in-use";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

// BR-G3: an exam type of an exam routine stays (its foreign key,
// onDelete: Restrict, too). Exam Assign adds its own check when it comes.
export const EXAM_TYPES: NameStatusResource = {
  table: prisma.examType,
  nouns: EXAM_TYPE_NOUNS,
  path: EXAMINATION_PATH.examTypes,
  inUse: EXAM_TYPE_IN_USE,
};
