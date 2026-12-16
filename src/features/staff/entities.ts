// Staff module pages built so far (PRD §4.3 Staff Manage ▸, §5.2). Plain
// data, so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const STAFF_PATH = {
  departments: "/admin/staff/departments",
  designations: "/admin/staff/designations",
} as const;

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
