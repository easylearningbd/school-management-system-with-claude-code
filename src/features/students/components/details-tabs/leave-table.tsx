"use client";

import { useId } from "react";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { TablePagination } from "@/components/shared/table-pagination";
import type { StudentLeaveRow } from "@/features/leave/history";
import { LeaveStatusBadge } from "@/features/leave/components/leave-cells";
import type { ListPage } from "@/lib/pagination";

// The Leave tab's table (Student Details Leave 2.png): Date, Type, Days,
// Status, Request By, Approved By; newest first, 10 a page (?page=,
// ?perPage=, beside ?tab=). Read-only for admins and teachers alike: the
// requests are changed in the Request Log. The columns are functions, so
// it lives on the client.

const COLUMNS: DataTableColumn<StudentLeaveRow>[] = [
  {
    key: "date",
    header: "Date",
    rowHeader: true,
    className: "whitespace-nowrap",
    cell: (row) => row.dates,
  },
  {
    key: "type",
    header: "Type",
    className: "wrap-anywhere",
    cell: (row) => row.leaveType,
  },
  {
    key: "days",
    header: "Days",
    className: "text-center",
    cell: (row) => row.days,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <LeaveStatusBadge status={row.status} />,
  },
  {
    key: "requestedBy",
    header: "Request By",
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
];

export function LeaveTable({ page }: { page: ListPage<StudentLeaveRow> }) {
  const titleId = useId();
  return (
    <div>
      <h3 id={titleId} className="sr-only">
        Leave requests
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={page.rows}
        firstSerial={1}
        serialLabel={null}
        tableClassName="min-w-200"
        footer={
          page.total > 0 ? (
            <TablePagination
              page={page.page}
              perPage={page.perPage}
              pageCount={page.pageCount}
            />
          ) : null
        }
      />
    </div>
  );
}
