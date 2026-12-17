// Routine pages built so far (PRD §4.3 Routines, §4.4 T-04/T-05, §4.5 S-03,
// §5). Plain data, so the sidebar, the pages and client components can all
// use it.

/** The two areas that edit the class routine (OQ-3: teachers as admins). */
export type RoutineEditorRole = "admin" | "teacher";

export const CLASS_ROUTINE_PATH = {
  admin: "/admin/routines/class-routine",
  teacher: "/teacher/routines/class-routine",
  // The student pages live under /dashboard (PRD §5.4 as built).
  student: "/dashboard/class-routine",
} as const;

/** The Add page of an editor's calendar (A-15, T-05). */
export function classRoutineNewPath(role: RoutineEditorRole): string {
  return `${CLASS_ROUTINE_PATH[role]}/new`;
}
