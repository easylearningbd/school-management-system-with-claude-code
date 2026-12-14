"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { StatusPill } from "@/components/shared/status-pill";
import { TwoPanelManager } from "@/components/shared/two-panel-manager";
import { Badge } from "@/components/ui/badge";
import type { ActionResult } from "@/lib/action-result";
import { formatClockTime } from "@/lib/format";
import type { ListPage } from "@/lib/pagination";
import { TIME_SCHEDULE_NOUNS } from "../../entities";
import { slotName, TYPE_LABEL, type TimeScheduleTypeValue } from "../rules";
import type { TimeScheduleRow } from "../schemas";
import { TimeScheduleForm } from "./time-schedule-form";

// A-12 Time Schedule (Time Schedule.png): the Add / Edit form on the left;
// Sr No, Type, Start Time, End Time, Status, Action on the right. No row
// checkboxes, as designed.

/** "• Class" with a green dot, "• Exam" with a dark one. */
function TypePill({ type }: { type: TimeScheduleTypeValue }) {
  return type === "CLASS" ? (
    <Badge tone="success">{TYPE_LABEL.CLASS}</Badge>
  ) : (
    <Badge tone="neutral" dotClassName="bg-foreground">
      {TYPE_LABEL.EXAM}
    </Badge>
  );
}

const COLUMNS: DataTableColumn<TimeScheduleRow>[] = [
  {
    key: "type",
    header: "Type",
    className: "w-[18%]",
    cell: (row) => <TypePill type={row.type} />,
  },
  {
    key: "startTime",
    header: "Start Time",
    // The start time names the row for screen readers: it is what tells
    // two slots of one type apart.
    rowHeader: true,
    className: "w-[20%] whitespace-nowrap",
    cell: (row) => formatClockTime(row.startTime),
  },
  {
    key: "endTime",
    header: "End Time",
    className: "w-[20%] whitespace-nowrap",
    cell: (row) => formatClockTime(row.endTime),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type TimeScheduleManagerProps = {
  list: ListPage<TimeScheduleRow>;
  actions: {
    create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
    update: (
      id: unknown,
      input: unknown,
    ) => Promise<ActionResult<{ id: number }>>;
    remove: (id: unknown) => Promise<ActionResult>;
  };
};

export function TimeScheduleManager({
  list,
  actions,
}: TimeScheduleManagerProps) {
  return (
    <TwoPanelManager
      nouns={TIME_SCHEDULE_NOUNS}
      list={list}
      columns={COLUMNS}
      rowName={slotName}
      remove={actions.remove}
      form={({ editing, exitEdit }) => (
        <TimeScheduleForm
          editing={editing}
          onCreate={actions.create}
          onUpdate={actions.update}
          onExitEdit={exitEdit}
        />
      )}
    />
  );
}
