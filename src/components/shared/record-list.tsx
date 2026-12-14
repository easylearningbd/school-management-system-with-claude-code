"use client";

import { useId } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { TablePagination } from "@/components/shared/table-pagination";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import type { ActionResult } from "@/lib/action-result";
import { firstSerial, type ListPage } from "@/lib/pagination";
import { recordMessages, type RecordNouns } from "@/lib/record";

// The table card of a list page whose add and edit forms are pages of their
// own (Class Setup.png, Subject.png): the rows, a pencil that opens the edit
// page, a trash button that asks first, and the pagination.

type RecordListProps<Row extends { id: number }> = {
  nouns: RecordNouns;
  list: ListPage<Row>;
  /** The data columns; Action (edit, delete) is added at the end. */
  columns: readonly DataTableColumn<Row>[];
  /** How a row is named in its buttons: "Edit {name}", "Delete {name}". */
  rowName: (row: Row) => string;
  /** The dialog's first line; by default "“{name}” will be deleted." */
  describe?: (row: Row) => string;
  editHref: (row: Row) => string;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function RecordList<Row extends { id: number }>({
  nouns,
  list,
  columns,
  rowName,
  describe,
  editHref,
  remove,
}: RecordListProps<Row>) {
  const m = recordMessages(nouns);
  const titleId = useId();
  const { askOne, deleting, dialog } = useDeleteDialog<Row>({
    messages: m,
    describe: describe ?? ((row) => m.willBeDeleted(rowName(row))),
    remove,
  });

  const allColumns: DataTableColumn<Row>[] = [
    ...columns,
    {
      key: "action",
      header: "Action",
      className: "w-32 text-right",
      cell: (row) => (
        <RowActions
          name={rowName(row)}
          edit={{ href: editHref(row) }}
          onDelete={() => askOne(row)}
          disabled={deleting}
        />
      ),
    },
  ];

  return (
    <>
      <Card>
        <CardHeader title={nouns.title} titleId={titleId} />
        <DataTable
          labelledBy={titleId}
          columns={allColumns}
          rows={list.rows}
          firstSerial={firstSerial(list.page, list.perPage)}
          footer={
            <TablePagination
              page={list.page}
              perPage={list.perPage}
              pageCount={list.pageCount}
            />
          }
        />
      </Card>
      {dialog}
    </>
  );
}
