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
  /**
   * The page title, its breadcrumb and the list card's title, when they
   * aren't nouns.title: Student Category 2.png says "Category List" there
   * and "Add Student Category" on the form.
   */
  title?: string;
  /** The serial column's header, when it isn't "Sr No" ("SL"). */
  serialLabel?: string;
  /** The Name column's width class, when it isn't Class.png's. */
  nameWidth?: string;
  list: ListPage<NameStatusRow>;
  actions: NameStatusActions;
};

export function NameStatusPage({
  nouns,
  title = nouns.title,
  serialLabel,
  nameWidth,
  list,
  actions,
}: NameStatusPageProps) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: title },
        ]}
      />
      <NameStatusManager
        nouns={nouns}
        listTitle={title}
        serialLabel={serialLabel}
        nameWidth={nameWidth}
        list={list}
        actions={actions}
      />
    </>
  );
}
