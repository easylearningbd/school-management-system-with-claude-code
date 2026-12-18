// Examination pages built so far (PRD §4.3 Examination ▸, §5.2). Plain
// data, so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const EXAMINATION_PATH = {
  examTypes: "/admin/examination/exam-types",
  marksGrades: "/admin/examination/marks-grades",
  settings: "/admin/examination/settings",
  examAssign: "/admin/examination/exam-assign",
} as const;

/** A-22's Add page and an assign's Edit page. */
export const examAssignNewPath = `${EXAMINATION_PATH.examAssign}/new`;
export function examAssignEditPath(id: number): string {
  return `${EXAMINATION_PATH.examAssign}/${id}/edit`;
}

/** The two areas that enter marks (OQ-3: teachers as admins, every class). */
export type MarksEditorRole = "admin" | "teacher";

/** A-23/A-24 (admin) and T-08/T-09 (teacher): the same pages in each area. */
export const MARKS_REGISTER_PATH = {
  admin: "/admin/examination/marks-register",
  teacher: "/teacher/examination/marks-register",
} as const;

export function marksRegisterNewPath(role: MarksEditorRole): string {
  return `${MARKS_REGISTER_PATH[role]}/new`;
}

export function marksRegisterEditPath(
  role: MarksEditorRole,
  id: number,
): string {
  return `${MARKS_REGISTER_PATH[role]}/${id}/edit`;
}

/** S-09: the student's own marksheet (the student pages live under /dashboard). */
export const MARKSHEET_PATH = { student: "/dashboard/marksheet" } as const;

export const MARKS_REGISTER_NOUNS: RecordNouns = {
  singular: "marks register",
  plural: "marks registers",
  title: "Marks Register",
};

export const EXAM_ASSIGN_NOUNS: RecordNouns = {
  singular: "exam assign",
  plural: "exam assigns",
  title: "Exam Assign",
};

export const EXAM_TYPE_NOUNS: RecordNouns = {
  singular: "exam type",
  plural: "exam types",
  title: "Exam Type",
};

export const MARKS_GRADE_NOUNS: RecordNouns = {
  singular: "marks grade",
  plural: "marks grades",
  title: "Marks Grade",
};
