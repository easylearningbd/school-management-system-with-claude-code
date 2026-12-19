"use client";

import { Eye } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { RowActions } from "@/components/shared/row-actions";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import { IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { recordMessages } from "@/lib/record";
import { LEAVE_REQUEST_NOUNS, myLeaveRequestPath } from "../../entities";
import {
  LeaveAttachmentLink,
  LeaveStatusBadge,
} from "../../components/leave-cells";
import { formatLeaveDates } from "../../rules";
import type { LeaveRequestRow } from "../../schemas";

// S-07 the student's own requests (Student Leave Request 2.png): Sl No,
// Student, Leave Date, Leave Type, Status, Requested By, Attachment and
// Action: the pencil and the trash while a request is Pending, the eye
// once it is decided.

/** "Leave request 20 Dec 2026 – 22 Dec 2026", as its buttons read it out. */
function rowName(row: LeaveRequestRow): string {
  return `leave request ${formatLeaveDates(row.startDate, row.endDate)}`;
}

const DATA_COLUMNS: DataTableColumn<LeaveRequestRow>[] = [
  {
    key: "student",
    header: "Student",
    className: "wrap-anywhere",
    cell: (row) => row.studentName,
  },
  {
    key: "date",
    header: "Leave Date",
    rowHeader: true,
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
    key: "attachment",
    header: "Attachment",
    className: "whitespace-nowrap",
    cell: (row) => (
      <LeaveAttachmentLink attachment={row.attachment} name={rowName(row)} />
    ),
  },
];

export function MyLeaveList({
  list,
  remove,
}: {
  list: ListPage<LeaveRequestRow>;
  remove: (id: unknown) => Promise<ActionResult>;
}) {
  const m = recordMessages(LEAVE_REQUEST_NOUNS);
  const { askOne, deleting, dialog } = useDeleteDialog<LeaveRequestRow>({
    messages: m,
    title: (row) =>
      `Delete your leave request for ${formatLeaveDates(row.startDate, row.endDate)}?`,
    describe: (row) =>
      row.attachment
        ? "The request and its attachment will be deleted."
        : "The request will be deleted.",
    remove,
  });
  const columns: DataTableColumn<LeaveRequestRow>[] = [
    ...DATA_COLUMNS,
    {
      key: "action",
      header: "Action",
      className: "w-32 text-right",
      cell: (row) =>
        row.status === "PENDING" ? (
          <RowActions
            name={rowName(row)}
            edit={{ href: myLeaveRequestPath(row.id) }}
            onDelete={() => askOne(row)}
            disabled={deleting}
          />
        ) : (
          <IconLink
            label={`View ${rowName(row)}`}
            icon={<Icon icon={Eye} size={16} />}
            href={myLeaveRequestPath(row.id)}
          />
        ),
    },
  ];
  return (
    <>
      <RecordTable
        title="Leave Request"
        list={list}
        columns={columns}
        serialLabel="Sl No"
        tableClassName="min-w-[1000px]"
      />
      {dialog}
    </>
  );
}
