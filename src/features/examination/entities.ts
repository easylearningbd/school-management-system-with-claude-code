// Examination pages built so far (PRD §4.3 Examination ▸, §5.2). Plain
// data, so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const EXAMINATION_PATH = {
  examTypes: "/admin/examination/exam-types",
  marksGrades: "/admin/examination/marks-grades",
  settings: "/admin/examination/settings",
} as const;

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
