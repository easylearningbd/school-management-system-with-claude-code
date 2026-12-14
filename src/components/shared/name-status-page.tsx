import { PageHeader } from "@/components/layout/page-header";
import {
  NameStatusManager,
  type NameStatusActions,
} from "@/components/shared/name-status-manager";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { NameStatusRow } from "@/lib/name-status";
import type { RecordNouns } from "@/lib/record";
import type { ListPage } from "@/lib/pagination";

// A whole name + status setup page: title, "Home > Class" and the two
// panels. Admin only, like every setup table (PRD §2.2); the page checks.
type NameStatusPageProps = {
  nouns: RecordNouns;
  list: ListPage<NameStatusRow>;
  actions: NameStatusActions;
};

export function NameStatusPage({ nouns, list, actions }: NameStatusPageProps) {
  return (
    <>
      <PageHeader
        title={nouns.title}
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: nouns.title },
        ]}
      />
      <NameStatusManager nouns={nouns} list={list} actions={actions} />
    </>
  );
}
