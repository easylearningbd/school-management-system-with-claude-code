"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { LEAVE_REQUEST_NOUNS, leaveRequestEditPath } from "../../entities";
import {
  LeaveAttachmentLink,
  LeaveStatusBadge,
} from "../../components/leave-cells";
import { LEAVE_MESSAGES as M } from "../../rules";
import type { LeaveRequestRow } from "../../schemas";

// A-41 the Request Log (Leave Request 2.png): Sl No, Student, Date, Leave
// Type, Status, Requested By, Approved By, Attachment and Action (pencil,
// trash).

const COLUMNS: DataTableColumn<LeaveRequestRow>[] = [
  {
    key: "student",
    header: "Student",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.studentName,
  },
  {
    key: "date",
    header: "Date",
    className: "whitespace-nowrap",
    cell: (row) => row.dates,
  },
  {
    key: "leaveType",
    header: "Leave Type",
    className: "wrap-anywhere",
    cell: (row) => row.leaveType,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <LeaveStatusBadge status={row.status} />,
  },
  {
    key: "requestedBy",
    header: "Requested By",
    className: "wrap-anywhere",
    cell: (row) => row.requestedBy,
  },
  {
    key: "approvedBy",
    header: "Approved By",
    className: "wrap-anywhere",
    cell: (row) =>
      row.approvedBy ?? <span aria-label="Not decided yet">—</span>,
  },
  {
    key: "attachment",
    header: "Attachment",
    className: "whitespace-nowrap",
    cell: (row) => (
      <LeaveAttachmentLink
        attachment={row.attachment}
        name={`${row.studentName}'s leave request`}
      />
    ),
  },
];

/** "Emily Parker's leave request, 20 Dec 2026 – 22 Dec 2026 / (3 Days)". */
function rowName(row: LeaveRequestRow): string {
  return `${row.studentName}'s leave request, ${row.dates}`;
}

export function LeaveRequestList({
  list,
  remove,
}: {
  list: ListPage<LeaveRequestRow>;
  remove: (id: unknown) => Promise<ActionResult>;
}) {
  return (
    <RecordList
      nouns={LEAVE_REQUEST_NOUNS}
      list={list}
      columns={COLUMNS}
      serialLabel="Sl No"
      rowName={rowName}
      confirmTitle={(row) =>
        M.confirmDelete(row.studentName, row.startDate, row.endDate)
      }
      describe={(row) =>
        row.attachment
          ? "The request and its attachment will be deleted."
          : "The request will be deleted."
      }
      editHref={(row) => leaveRequestEditPath(row.id)}
      remove={remove}
      tableClassName="min-w-[1100px]"
    />
  );
}
