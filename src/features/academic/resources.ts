// Each academic setup table, tied to its page and its nouns. The Prisma
// delegates fit NameStatusTable as they are, so no wrapper code is needed.
import "server-only";
import { admissionInUse } from "@/features/admission/in-use";
import { attendanceInUse } from "@/features/attendance/in-use";
import { routineInUse } from "@/features/routines/class-routine/in-use";
import { examAssignInUse } from "@/features/examination/exam-assign/in-use";
import { feesAssignInUse } from "@/features/fees/assign/in-use";
import { homeworkInUse } from "@/features/homework/homework/in-use";
import { examRoutineInUse } from "@/features/routines/exam-routine/in-use";
import { prisma } from "@/lib/db";
import type { NameStatusResource } from "@/lib/name-status-crud";
import {
  ACADEMIC_PATH,
  CLASS_NOUNS,
  SECTION_NOUNS,
  SHIFT_NOUNS,
} from "./entities";

// BR-G3: a class, section or shift that students are enrolled in (in any
// session), a class or section in a Class Setup, or one the class routine,
// the exam routine, an exam assign, homework, attendance, an online
// application or a fees assign (class and section) uses can't be deleted.
// The foreign keys (onDelete: Restrict) refuse it too; these
// checks say why first, students first. Later users add their own checks
// here.

type EnrollmentColumn = "classId" | "sectionId" | "shiftId";

/** The ids that some enrollment uses in `column`. */
async function enrolledIn(
  column: EnrollmentColumn,
  ids: number[],
): Promise<number[]> {
  const rows = await prisma.studentEnrollment.findMany({
    where: { [column]: { in: ids } },
    select: { [column]: true },
    distinct: [column],
  });
  return rows.flatMap((row) => {
    const id = row[column];
    return typeof id === "number" ? [id] : [];
  });
}

function studentsCheck(
  column: EnrollmentColumn,
  noun: "class" | "section" | "shift",
  plural: string,
) {
  return {
    find: (ids: number[]) => enrolledIn(column, ids),
    one: `This ${noun} has students and can't be deleted.`,
    many: `Some selected ${plural} have students. Nothing was deleted.`,
  };
}

export const CLASSES: NameStatusResource = {
  table: prisma.schoolClass,
  nouns: CLASS_NOUNS,
  path: ACADEMIC_PATH.classes,
  inUse: [
    studentsCheck("classId", "class", "classes"),
    {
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
    routineInUse("classId", "class", "classes"),
    examRoutineInUse("classId", "class", "classes"),
    examAssignInUse("classId", "class", "classes"),
    homeworkInUse("classId", "class", "classes"),
    attendanceInUse("classId", "class", "classes"),
    admissionInUse("classId", "class", "classes"),
    feesAssignInUse("classId", "class", "classes"),
  ],
};

export const SECTIONS: NameStatusResource = {
  table: prisma.section,
  nouns: SECTION_NOUNS,
  path: ACADEMIC_PATH.sections,
  inUse: [
    studentsCheck("sectionId", "section", "sections"),
    {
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
    routineInUse("sectionId", "section", "sections"),
    examRoutineInUse("sectionId", "section", "sections"),
    examAssignInUse("sectionId", "section", "sections"),
    homeworkInUse("sectionId", "section", "sections"),
    attendanceInUse("sectionId", "section", "sections"),
    admissionInUse("sectionId", "section", "sections"),
    feesAssignInUse("sectionId", "section", "sections"),
  ],
};

export const SHIFTS: NameStatusResource = {
  table: prisma.shift,
  nouns: SHIFT_NOUNS,
  path: ACADEMIC_PATH.shifts,
  inUse: [
    studentsCheck("shiftId", "shift", "shifts"),
    routineInUse("shiftId", "shift", "shifts"),
    admissionInUse("shiftId", "shift", "shifts"),
  ],
};
