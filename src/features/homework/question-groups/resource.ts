// The question_group table, tied to its page and its nouns. Admins and
// teachers manage it alike (OQ-11), each on their own page: the resource of
// an area lists and pages through that area's path.
import "server-only";
import {
  type HomeworkEditorRole,
  QUESTION_GROUP_NOUNS,
  QUESTION_GROUP_PATH,
} from "@/features/homework/entities";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";
import { QUESTION_GROUP_IN_USE } from "./in-use";

// BR-G3: a group with questions stays (their foreign key, onDelete:
// Restrict, too).
export function questionGroupResource(
  role: HomeworkEditorRole,
): NameStatusResource {
  return {
    table: prisma.questionGroup,
    nouns: QUESTION_GROUP_NOUNS,
    path: QUESTION_GROUP_PATH[role],
    inUse: QUESTION_GROUP_IN_USE,
  };
}
