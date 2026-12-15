// Student module pages built so far (PRD §4.3 Students ▸, §5.2). Plain data,
// so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const STUDENTS_PATH = {
  categories: "/admin/students/categories",
} as const;

export const STUDENT_CATEGORY_NOUNS: RecordNouns = {
  singular: "student category",
  plural: "student categories",
  title: "Student Category",
};
