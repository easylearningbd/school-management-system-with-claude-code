// Student module pages built so far (PRD §4.3 Students ▸, §5.2). Plain data,
// so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const STUDENTS_PATH = {
  students: "/admin/students",
  categories: "/admin/students/categories",
  // A-34 Promote Students.
  promote: "/admin/students/promote",
  // PRD §5.2: guardians sit at the top level of the admin area.
  guardians: "/admin/guardians",
} as const;

/** The teacher's read-only pages of the Students menu (PRD §5.3). */
export const TEACHER_STUDENTS_PATH = {
  students: "/teacher/students",
  guardians: "/teacher/guardians",
} as const;

/** A student's pages: Details (A-55, T-18) and Student Edit (A-32). */
export function studentDetailsPath(
  role: "admin" | "teacher",
  id: number,
): string {
  const list =
    role === "admin" ? STUDENTS_PATH.students : TEACHER_STUDENTS_PATH.students;
  return `${list}/${id}`;
}

export function studentEditPath(id: number): string {
  return `${STUDENTS_PATH.students}/${id}/edit`;
}

export const STUDENT_NOUNS: RecordNouns = {
  singular: "student",
  plural: "students",
  title: "Student",
};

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
