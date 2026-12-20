"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import { Badge } from "@/components/ui/badge";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { FEES_GROUP_NOUNS } from "../../entities";
import { NO_VALUE } from "../../rules";
import { ADMISSION_TAG } from "../rules";
import type { FeesGroupRow } from "../schemas";
import { FeesGroupForm } from "./fees-group-form";

// A-43 Fees Group (Fees Group 2.png): the Add / Edit form on the left; SL,
// Name, Description, Status, Action on the right. A group flagged Online
// Admission Fees has an "Admission" tag after its name (BR-F6). No row
// checkboxes, as designed.

const COLUMNS: DataTableColumn<FeesGroupRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[30%] min-w-44 wrap-anywhere",
    cell: (row) => (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{row.name}</span>
        {row.isOnlineAdmissionFee ? (
          <Badge tone="info" dot={false}>
            {ADMISSION_TAG}
          </Badge>
        ) : null}
      </span>
    ),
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

type FeesGroupManagerProps = {
  list: ListPage<FeesGroupRow>;
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function FeesGroupManager({ list, actions }: FeesGroupManagerProps) {
  return (
    <TwoPanelManager
      nouns={FEES_GROUP_NOUNS}
      serialLabel="SL"
      list={list}
      columns={COLUMNS}
      rowName={(row) => row.name}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <FeesGroupForm
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
