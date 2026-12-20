// Fees pages (PRD §4.3 Finance ▸ Fees, §5): A-43 Fees Group and A-44 Fees
// Type so far; Fees Master, Assign and Collect come in later parts. Plain
// data, so the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const FEES_PATH = {
  groups: "/admin/fees/groups",
  types: "/admin/fees/types",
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
