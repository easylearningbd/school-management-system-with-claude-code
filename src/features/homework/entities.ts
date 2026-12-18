// Homework pages (PRD §4.3 Homeworks ▸, §4.4, §4.5, §5): A-26-A-30 for
// admins, T-10/T-11 and the same question pages for teachers (OQ-11: as
// admins), S-06 for students. Plain data, so the sidebar, the pages and
// client components can all use it.
import type { RecordNouns } from "@/lib/record";

/** The two areas that manage homework (OQ-2/OQ-3: teachers as admins). */
export type HomeworkEditorRole = "admin" | "teacher";

/** A-26/T-10 the homework list; S-06 the student's homework. */
export const HOMEWORK_PATH = {
  admin: "/admin/homework",
  teacher: "/teacher/homework",
  student: "/dashboard/homework",
} as const;

/** A-28 Question Group, in each editor area. */
export const QUESTION_GROUP_PATH = {
  admin: "/admin/homework/question-groups",
  teacher: "/teacher/homework/question-groups",
} as const;

/** A-29 Question List, in each editor area. */
export const QUESTION_PATH = {
  admin: "/admin/homework/questions",
  teacher: "/teacher/homework/questions",
} as const;

/** A-30 Question Create. */
export function questionNewPath(role: HomeworkEditorRole): string {
  return `${QUESTION_PATH[role]}/new`;
}

export function questionEditPath(role: HomeworkEditorRole, id: number): string {
  return `${QUESTION_PATH[role]}/${id}/edit`;
}

/** A-27/T-11 Homework add. */
export function homeworkNewPath(role: HomeworkEditorRole): string {
  return `${HOMEWORK_PATH[role]}/new`;
}

export function homeworkEditPath(role: HomeworkEditorRole, id: number): string {
  return `${HOMEWORK_PATH[role]}/${id}/edit`;
}

/** A homework's submissions and their marks. */
export function homeworkSubmissionsPath(
  role: HomeworkEditorRole,
  id: number,
): string {
  return `${HOMEWORK_PATH[role]}/${id}/submissions`;
}

/** S-06 one homework of the student: its details and the submit form. */
export function studentHomeworkPath(id: number): string {
  return `${HOMEWORK_PATH.student}/${id}`;
}

export const QUESTION_GROUP_NOUNS: RecordNouns = {
  singular: "question group",
  plural: "question groups",
  title: "Question Group",
};

export const QUESTION_NOUNS: RecordNouns = {
  singular: "question",
  plural: "questions",
  title: "Question",
};

export const HOMEWORK_NOUNS: RecordNouns = {
  singular: "homework",
  plural: "homework",
  title: "Homework",
};
