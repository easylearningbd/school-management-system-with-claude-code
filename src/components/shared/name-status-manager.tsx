"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { NameStatusForm } from "@/components/shared/name-status-form";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import type { ActionResult } from "@/lib/action-result";
import type { NameStatusRow } from "@/lib/name-status";
import type { ListPage } from "@/lib/pagination";
import type { RecordNouns } from "@/lib/record";

// A two-panel name + status page (A-02 Class, A-03 Section, A-04 Shift,
// A-33 Student Category, A-50 Designation). The server actions come in as
// props, so each page passes its own.

export type NameStatusActions = {
  create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  update: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  remove: (id: unknown) => Promise<ActionResult>;
  /** Bulk delete. With it the table gets row checkboxes (as designed for
   * Class and Section, not Shift). */
  removeMany?: (ids: unknown) => Promise<ActionResult<{ count: number }>>;
};

type NameStatusManagerProps = {
  nouns: RecordNouns;
  /** The list card's title, when it isn't nouns.title. */
  listTitle?: string;
  /** The serial column's header, when it isn't "Sr No". */
  serialLabel?: string;
  /**
   * The Name column's width class. Class.png gives most of the room to
   * Status; Student Category 2.png, with its long names, gives it to Name.
   */
  nameWidth?: string;
  list: ListPage<NameStatusRow>;
  actions: NameStatusActions;
};

function columns(nameWidth: string): DataTableColumn<NameStatusRow>[] {
  return [
    {
      key: "name",
      header: "Name",
      rowHeader: true,
      className: `${nameWidth} wrap-anywhere`,
      cell: (row) => row.name,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusPill status={row.status} />,
    },
  ];
}

export function NameStatusManager({
  nouns,
  listTitle,
  serialLabel,
  nameWidth = "w-[34%]",
  list,
  actions,
}: NameStatusManagerProps) {
  return (
    <TwoPanelManager
      nouns={nouns}
      listTitle={listTitle}
      serialLabel={serialLabel}
      list={list}
      columns={columns(nameWidth)}
      rowName={(row) => row.name}
      remove={actions.remove}
      removeMany={actions.removeMany}
      form={({ editing, exitEdit }) => (
        <NameStatusForm
          nouns={nouns}
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
