"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { DEPARTMENT_NOUNS } from "../../entities";
import type { DepartmentRow, ManagerChoice } from "../schemas";
import { DepartmentForm } from "./department-form";

// A-49 Department (Staff Department 2.png): the Add / Edit form on the left;
// SL, Name, Manager, Status, Action on the right. No row checkboxes, as
// designed.

const COLUMNS: DataTableColumn<DepartmentRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[48%] wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "manager",
    header: "Manager",
    className: "wrap-anywhere",
    cell: (row) => row.managerName ?? "N/A",
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type DepartmentManagerProps = {
  list: ListPage<DepartmentRow>;
  managers: readonly ManagerChoice[];
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function DepartmentManager({
  list,
  managers,
  actions,
}: DepartmentManagerProps) {
  return (
    <TwoPanelManager
      nouns={DEPARTMENT_NOUNS}
      serialLabel="SL"
      list={list}
      columns={COLUMNS}
      rowName={(row) => row.name}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <DepartmentForm
          editing={editing}
          managers={managers}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
