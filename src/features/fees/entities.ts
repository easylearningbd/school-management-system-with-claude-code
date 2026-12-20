// Fees pages (PRD §4.3 Finance ▸ Fees, §5): A-43 Fees Group, A-44 Fees
// Type and A-45/A-46 Fees Master so far; Assign and Collect come in later
// parts. Plain data, so the sidebar, the pages and client components can
// all use it.
import type { RecordNouns } from "@/lib/record";

export const FEES_PATH = {
  groups: "/admin/fees/groups",
  types: "/admin/fees/types",
  masters: "/admin/fees/masters",
  newMaster: "/admin/fees/masters/new",
  editMaster: (id: number) => `/admin/fees/masters/${id}/edit`,
} as const;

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
