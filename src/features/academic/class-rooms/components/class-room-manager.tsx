"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { CLASS_ROOM_NOUNS } from "../../entities";
import type { ClassRoomRow } from "../schemas";
import { ClassRoomForm } from "./class-room-form";

// A-13 Class Room (Class Room.png): the Add / Edit form on the left; Sr No,
// Room No, Capacity, Status, Action on the right. No row checkboxes, as
// designed.

const COLUMNS: DataTableColumn<ClassRoomRow>[] = [
  {
    key: "roomNo",
    header: "Room No",
    rowHeader: true,
    className: "w-[28%] wrap-anywhere",
    cell: (row) => row.roomNo,
  },
  {
    key: "capacity",
    header: "Capacity",
    className: "w-[22%]",
    cell: (row) => row.capacity,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type ClassRoomManagerProps = {
  list: ListPage<ClassRoomRow>;
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function ClassRoomManager({ list, actions }: ClassRoomManagerProps) {
  return (
    <TwoPanelManager
      nouns={CLASS_ROOM_NOUNS}
      list={list}
      columns={COLUMNS}
      rowName={(row) => `Room ${row.roomNo}`}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <ClassRoomForm
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
