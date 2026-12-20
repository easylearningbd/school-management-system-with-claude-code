"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { FEES_TYPE_NOUNS } from "../../entities";
import { NO_VALUE } from "../../rules";
import type { FeesTypeRow } from "../schemas";
import { FeesTypeForm } from "./fees-type-form";

// A-44 Fees Type (Fees Type 2.png): the Add / Edit form on the left; SL,
// Name, Code, Description, Status, Action on the right. No row checkboxes,
// as designed.

const COLUMNS: DataTableColumn<FeesTypeRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[24%] min-w-40 wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "code",
    header: "Code",
    className: "whitespace-nowrap",
    cell: (row) => row.code ?? NO_VALUE,
  },
  {
    key: "description",
    header: "Description",
    // The whole description, wrapping. The minimum widths keep words whole
    // on a phone, where the table scrolls sideways instead.
    className: "min-w-48 wrap-anywhere",
    cell: (row) => row.description ?? NO_VALUE,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type FeesTypeManagerProps = {
  list: ListPage<FeesTypeRow>;
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function FeesTypeManager({ list, actions }: FeesTypeManagerProps) {
  return (
    <TwoPanelManager
      nouns={FEES_TYPE_NOUNS}
      serialLabel="SL"
      list={list}
      columns={COLUMNS}
      rowName={(row) => row.name}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <FeesTypeForm
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
