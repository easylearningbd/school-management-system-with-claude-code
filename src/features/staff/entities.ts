// Staff module pages built so far (PRD §4.3 Staff Manage ▸, §5.2). Plain
// data, so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const STAFF_PATH = {
  staff: "/admin/staff",
  newStaff: "/admin/staff/new",
  departments: "/admin/staff/departments",
  designations: "/admin/staff/designations",
} as const;

/**
 * A-48 Edit Staff, keyed by the teacher's user id: teachers made by the
 * seed have no staff row until their first edit.
 */
export function staffEditPath(userId: string): string {
  return `${STAFF_PATH.staff}/${encodeURIComponent(userId)}/edit`;
}

// "Staff created successfully"; the messages that need a person say "staff
// member" (STAFF_MESSAGES).
export const STAFF_NOUNS: RecordNouns = {
  singular: "staff",
  plural: "staff",
  title: "Staff",
};

export const DEPARTMENT_NOUNS: RecordNouns = {
  singular: "department",
  plural: "departments",
  title: "Department",
};

export const DESIGNATION_NOUNS: RecordNouns = {
  singular: "designation",
  plural: "designations",
  title: "Designation",
};
