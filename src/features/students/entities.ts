// Student module pages built so far (PRD §4.3 Students ▸, §5.2). Plain data,
// so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const STUDENTS_PATH = {
  categories: "/admin/students/categories",
  // PRD §5.2: guardians sit at the top level of the admin area.
  guardians: "/admin/guardians",
} as const;

/** The teacher's read-only pages of the Students menu (PRD §5.3). */
export const TEACHER_STUDENTS_PATH = {
  guardians: "/teacher/guardians",
} as const;

export const GUARDIAN_NOUNS: RecordNouns = {
  singular: "guardian",
  plural: "guardians",
  title: "Guardian",
};

export const STUDENT_CATEGORY_NOUNS: RecordNouns = {
  singular: "student category",
  plural: "student categories",
  title: "Student Category",
};
