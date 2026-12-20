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
  /** "Sr No" by default; "SL" where the design says so; null for none. */
  serialLabel?: string | null;
  selection?: RowSelection<Row>;
  /** On the right of the card title, e.g. a SearchBox. */
  headerAction?: ReactNode;
  /** Passed to DataTable, e.g. a wider min-w-* for many columns. */
  tableClassName?: string;
  /** The empty state's words, when "No Data Available" isn't the right ones. */
  empty?: { title: string; message?: string };
  /** Narrower cell padding, for a table with very many columns. */
  dense?: boolean;
};

export function RecordTable<Row extends { id: RowId }>({
  title,
  list,
  columns,
  serialLabel,
  selection,
  headerAction,
  tableClassName,
  empty,
  dense,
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
        empty={empty}
        dense={dense}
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
