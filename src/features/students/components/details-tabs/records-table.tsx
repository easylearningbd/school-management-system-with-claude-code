"use client";

import { useId } from "react";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";

// A tab's table (Fees, Result, Exam, Attendance, Leave) while its module is
// not built: the design's columns over "No Data Available". The title is
// for screen readers; the design shows none above the table.

export type RecordsColumn = { header: string; className?: string };

type RecordsTableProps = {
  title: string;
  columns: readonly RecordsColumn[];
  /** "SL" on the Fees tab; the other tabs have no serial column. */
  serialLabel?: string | null;
  /** A wider min-w-* for many columns: below it the table scrolls. */
  tableClassName?: string;
};

export function RecordsTable({
  title,
  columns,
  serialLabel = null,
  tableClassName,
}: RecordsTableProps) {
  const titleId = useId();
  const tableColumns: DataTableColumn<{ id: number }>[] = columns.map(
    (column) => ({
      key: column.header,
      header: column.header,
      className: column.className,
      cell: () => null,
    }),
  );
  return (
    <div>
      <h3 id={titleId} className="sr-only">
        {title}
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={tableColumns}
        rows={[]}
        firstSerial={1}
        serialLabel={serialLabel}
        tableClassName={tableClassName}
      />
    </div>
  );
}
