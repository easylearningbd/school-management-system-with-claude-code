"use client";

import { useId } from "react";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { TablePagination } from "@/components/shared/table-pagination";
import type { AttendanceHistoryRow } from "@/features/attendance/history";
import type { ListPage } from "@/lib/pagination";

// The Attendance tab's table (Student Details Attendance 2.png): Date,
// Attendance, Note; newest first, 10 a page (?page=, ?perPage=, beside
// ?tab=). The columns are functions, so it lives on the client.

const COLUMNS: DataTableColumn<AttendanceHistoryRow>[] = [
  {
    key: "date",
    header: "Date",
    rowHeader: true,
    className: "whitespace-nowrap",
    cell: (row) => row.date,
  },
  { key: "status", header: "Attendance", cell: (row) => row.status },
  {
    key: "note",
    header: "Note",
    className: "wrap-anywhere",
    cell: (row) => row.note,
  },
];

export function AttendanceTable({
  page,
}: {
  page: ListPage<AttendanceHistoryRow>;
}) {
  const titleId = useId();
  return (
    <div>
      <h3 id={titleId} className="sr-only">
        Attendance
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={page.rows}
        firstSerial={1}
        serialLabel={null}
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
