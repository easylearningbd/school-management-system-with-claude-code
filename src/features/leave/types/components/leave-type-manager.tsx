"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { LEAVE_TYPE_NOUNS } from "../../entities";
import { LEAVE_ROLE_LABEL, shortDescription } from "../rules";
import type { LeaveTypeRow } from "../schemas";
import { LeaveTypeForm } from "./leave-type-form";

// A-40 Leave Type (Leave Type 2.png): the Add / Edit form on the left; SL,
// Name, Short Desc, Role, Status, Action on the right. No row checkboxes,
// as designed.

const COLUMNS: DataTableColumn<LeaveTypeRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[28%] wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "description",
    header: "Short Desc",
    className: "wrap-anywhere",
    // The whole description on hover when it is cut.
    cell: (row) => (
      <span title={row.description ?? undefined}>
        {shortDescription(row.description)}
      </span>
    ),
  },
  {
    key: "role",
    header: "Role",
    cell: (row) => LEAVE_ROLE_LABEL[row.role],
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type LeaveTypeManagerProps = {
  list: ListPage<LeaveTypeRow>;
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function LeaveTypeManager({ list, actions }: LeaveTypeManagerProps) {
  return (
    <TwoPanelManager
      nouns={LEAVE_TYPE_NOUNS}
      serialLabel="SL"
      list={list}
      columns={COLUMNS}
      rowName={(row) => row.name}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <LeaveTypeForm
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
