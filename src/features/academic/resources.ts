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

// BR-G3: a class or section in a Class Setup can't be deleted. The foreign
// keys (onDelete: Restrict) refuse it too; these checks say why first. Later
// users (enrollment, routines…) add their own checks here.

export const CLASSES: NameStatusResource = {
  table: prisma.schoolClass,
  nouns: CLASS_NOUNS,
  path: ACADEMIC_PATH.classes,
  inUse: {
    find: async (ids) => {
      const setups = await prisma.classSetup.findMany({
        where: { classId: { in: ids } },
        select: { classId: true },
      });
      return setups.map((setup) => setup.classId);
    },
    one: "This class is used in Class Setup and can't be deleted.",
    many: "Some selected classes are used in Class Setup. Nothing was deleted.",
  },
};

export const SECTIONS: NameStatusResource = {
  table: prisma.section,
  nouns: SECTION_NOUNS,
  path: ACADEMIC_PATH.sections,
  inUse: {
    find: async (ids) => {
      const links = await prisma.classSetupSection.findMany({
        where: { sectionId: { in: ids } },
        select: { sectionId: true },
        distinct: ["sectionId"],
      });
      return links.map((link) => link.sectionId);
    },
    one: "This section is used in Class Setup and can't be deleted.",
    many: "Some selected sections are used in Class Setup. Nothing was deleted.",
  },
};

export const SHIFTS: NameStatusResource = {
  table: prisma.shift,
  nouns: SHIFT_NOUNS,
  path: ACADEMIC_PATH.shifts,
};
