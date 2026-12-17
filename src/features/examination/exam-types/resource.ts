// The exam_type table, tied to its page and its nouns. The Prisma delegate
// fits NameStatusTable as it is, so no wrapper code is needed.
import "server-only";
import {
  EXAM_TYPE_NOUNS,
  EXAMINATION_PATH,
} from "@/features/examination/entities";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";

// BR-G3: nothing uses an exam type yet. When exam routine and exam assign
// point here (onDelete: Restrict), they add an `inUse` check with the
// message "This exam type is used by exams and can't be deleted.", as
// DESIGNATIONS does for staff.
export const EXAM_TYPES: NameStatusResource = {
  table: prisma.examType,
  nouns: EXAM_TYPE_NOUNS,
  path: EXAMINATION_PATH.examTypes,
};
