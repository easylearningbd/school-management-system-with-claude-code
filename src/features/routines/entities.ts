// Routine pages built so far (PRD §4.3 Routines, §4.4 T-04…T-07, §4.5 S-03,
// S-05, §5). Plain data, so the sidebar, the pages and client components can
// all use it.
import type { RecordNouns } from "@/lib/record";

/** The two areas that edit the class and exam routines (OQ-3: teachers as admins). */
export type RoutineEditorRole = "admin" | "teacher";

export const CLASS_ROUTINE_PATH = {
  admin: "/admin/routines/class-routine",
  teacher: "/teacher/routines/class-routine",
  // The student pages live under /dashboard (PRD §5.4 as built).
  student: "/dashboard/class-routine",
} as const;

export const EXAM_ROUTINE_PATH = {
  admin: "/admin/routines/exam-routine",
  teacher: "/teacher/routines/exam-routine",
  student: "/dashboard/exam-routine",
} as const;

/** One routine is one date of an exam (BR-R4). */
export const EXAM_ROUTINE_NOUNS: RecordNouns = {
  singular: "exam routine",
  plural: "exam routines",
  title: "Exam Routine",
};

/** The Add page of an editor's calendar (A-15, T-05). */
export function classRoutineNewPath(role: RoutineEditorRole): string {
  return `${CLASS_ROUTINE_PATH[role]}/new`;
}

/** An editor's exam routine Add page (A-17, T-07). */
export function examRoutineNewPath(role: RoutineEditorRole): string {
  return `${EXAM_ROUTINE_PATH[role]}/new`;
}

/** An editor's exam routine Edit page. */
export function examRoutineEditPath(
  role: RoutineEditorRole,
  id: number,
): string {
  return `${EXAM_ROUTINE_PATH[role]}/${id}/edit`;
}
