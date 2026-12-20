// Fees pages (PRD §4.3 Finance ▸ Fees, §5): A-43 Fees Group, A-44 Fees
// Type, A-45/A-46 Fees Master, A-56/A-57 Fees Assign, Fees Collect, and the
// student's Fees page (S-04). Plain data, so the sidebar, the pages and
// client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const FEES_PATH = {
  groups: "/admin/fees/groups",
  types: "/admin/fees/types",
  masters: "/admin/fees/masters",
  newMaster: "/admin/fees/masters/new",
  editMaster: (id: number) => `/admin/fees/masters/${id}/edit`,
  assign: "/admin/fees/assign",
  newAssign: "/admin/fees/assign/new",
  editAssign: (id: number) => `/admin/fees/assign/${id}/edit`,
  /** Fees Collect: the search page, then one student's fees. */
  collect: "/admin/fees/collect",
  collectStudent: (studentId: number) => `/admin/fees/collect/${studentId}`,
  /** S-04: the student's own fees. */
  studentFees: "/dashboard/fees",
} as const;

export const FEES_ASSIGN_NOUNS: RecordNouns = {
  singular: "fees assign",
  plural: "fees assigns",
  title: "Fees Assign",
};

export const FEES_GROUP_NOUNS: RecordNouns = {
  singular: "fees group",
  plural: "fees groups",
  title: "Fees Group",
};

export const FEES_TYPE_NOUNS: RecordNouns = {
  singular: "fees type",
  plural: "fees types",
  title: "Fees Type",
};

export const FEES_MASTER_NOUNS: RecordNouns = {
  singular: "fees master",
  plural: "fees masters",
  title: "Fees Master",
};
