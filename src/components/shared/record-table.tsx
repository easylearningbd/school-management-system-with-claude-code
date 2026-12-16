"use client";

import { useId, type ReactNode } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import {
  DataTable,
  type DataTableColumn,
  type RowId,
  type RowSelection,
} from "@/components/shared/data-table";
import { TablePagination } from "@/components/shared/table-pagination";
import { firstSerial, type ListPage } from "@/lib/pagination";

// The table card of a list page: the card title (with a search box or other
// control on its right), one page of rows and the pagination. RecordList
// adds the Action column; a read-only list (the teacher's Parent List) uses
// this as it is.

export type RecordTableProps<Row extends { id: RowId }> = {
  /** The card title, e.g. "Parent List". */
  title: string;
  list: ListPage<Row>;
  columns: readonly DataTableColumn<Row>[];
  /** "Sr No" by default; "SL" where the design says so. */
  serialLabel?: string;
  selection?: RowSelection<Row>;
  /** On the right of the card title, e.g. a SearchBox. */
  headerAction?: ReactNode;
  /** Passed to DataTable, e.g. a wider min-w-* for many columns. */
  tableClassName?: string;
};

export function RecordTable<Row extends { id: RowId }>({
  title,
  list,
  columns,
  serialLabel,
  selection,
  headerAction,
  tableClassName,
}: RecordTableProps<Row>) {
  const titleId = useId();
  return (
    <Card>
      <CardHeader title={title} titleId={titleId} action={headerAction} />
      <DataTable
        labelledBy={titleId}
        columns={columns}
        rows={list.rows}
        firstSerial={firstSerial(list.page, list.perPage)}
        serialLabel={serialLabel}
        selection={selection}
        tableClassName={tableClassName}
        footer={
          <TablePagination
            page={list.page}
            perPage={list.perPage}
            pageCount={list.pageCount}
          />
        }
      />
    </Card>
  );
}
