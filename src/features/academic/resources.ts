// Each academic setup table, tied to its page and its nouns. The Prisma
// delegates fit NameStatusTable as they are, so no wrapper code is needed.
import "server-only";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";
import {
  ACADEMIC_PATH,
  CLASS_NOUNS,
  SECTION_NOUNS,
  SHIFT_NOUNS,
} from "./entities";

export const CLASSES: NameStatusResource = {
  table: prisma.schoolClass,
  nouns: CLASS_NOUNS,
  path: ACADEMIC_PATH.classes,
};

export const SECTIONS: NameStatusResource = {
  table: prisma.section,
  nouns: SECTION_NOUNS,
  path: ACADEMIC_PATH.sections,
};

export const SHIFTS: NameStatusResource = {
  table: prisma.shift,
  nouns: SHIFT_NOUNS,
  path: ACADEMIC_PATH.shifts,
};
