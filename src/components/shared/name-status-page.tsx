import type { BreadcrumbItem } from "@/components/layout/breadcrumb";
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
// panels. Admin only, like every setup table (PRD §2.2), but Question Group
// (OQ-11), which teachers manage too; the page checks the role.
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
  /** Home's link: the area's dashboard (the admin's when left out). */
  home?: string;
  /** Steps between Home and the page: "Homework" on Question Group 2.png. */
  trail?: readonly BreadcrumbItem[];
};

export function NameStatusPage({
  nouns,
  title = nouns.title,
  serialLabel,
  nameWidth,
  list,
  actions,
  home = DASHBOARD_PATH.admin,
  trail = [],
}: NameStatusPageProps) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[{ label: "Home", href: home }, ...trail, { label: title }]}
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
