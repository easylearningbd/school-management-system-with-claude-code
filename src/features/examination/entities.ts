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
