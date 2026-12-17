"use client";

import { useState, type ReactNode } from "react";
import type { DataTableColumn, RowId } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { RowActions } from "@/components/shared/row-actions";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { recordMessages, type RecordNouns } from "@/lib/record";

// The table card of a list page whose add and edit forms are pages of their
// own (Class Setup.png, Subject.png): the rows, a pencil that opens the edit
// page, a trash button that asks first, and the pagination.

type RecordListProps<Row extends { id: RowId }> = {
  nouns: RecordNouns;
  list: ListPage<Row>;
  /** The data columns; Action (edit, delete) is added at the end. */
  columns: readonly DataTableColumn<Row>[];
  /** How a row is named in its buttons: "Edit {name}", "Delete {name}". */
  rowName: (row: Row) => string;
  /** The dialog's first line; by default "“{name}” will be deleted." */
  describe?: (row: Row) => string;
  /** The dialog's title; by default "Delete this {noun}?". */
  confirmTitle?: (row: Row) => string;
  editHref: (row: Row) => string;
  remove: (id: unknown) => Promise<ActionResult>;
  /** The card title; nouns.title by default. */
  title?: string;
  /** "Sr No" by default; "SL" where the design says so. */
  serialLabel?: string;
  /**
   * Row checkboxes and a select-all, as the design draws them, before any
   * bulk action exists (Guardian List.png).
   */
  selectable?: boolean;
  /** On the right of the card title, e.g. a SearchBox. */
  headerAction?: ReactNode;
  tableClassName?: string;
  /** More buttons after a row's pencil and trash (Staff 2.png). */
  moreActions?: (row: Row) => ReactNode;
  /** Buttons before a row's pencil (Exam Routine: view and PDF). */
  leadingActions?: (row: Row) => ReactNode;
  /** The Action column's width when it holds more buttons; w-32 by default. */
  actionClassName?: string;
};

export function RecordList<Row extends { id: RowId }>({
  nouns,
  list,
  columns,
  rowName,
  describe,
  confirmTitle,
  editHref,
  remove,
  title = nouns.title,
  serialLabel,
  selectable = false,
  headerAction,
  tableClassName,
  moreActions,
  leadingActions,
  actionClassName = "w-32",
}: RecordListProps<Row>) {
  const m = recordMessages(nouns);
  const [selected, setSelected] = useState<ReadonlySet<Row["id"]>>(new Set());
  const { askOne, deleting, dialog } = useDeleteDialog<Row>({
    messages: m,
    describe: describe ?? ((row) => m.willBeDeleted(rowName(row))),
    title: confirmTitle,
    remove,
  });

  const allColumns: DataTableColumn<Row>[] = [
    ...columns,
    {
      key: "action",
      header: "Action",
      className: `${actionClassName} text-right`,
      cell: (row) => (
        <RowActions
          name={rowName(row)}
          edit={{ href: editHref(row) }}
          onDelete={() => askOne(row)}
          disabled={deleting}
          more={moreActions?.(row)}
          leading={leadingActions?.(row)}
        />
      ),
    },
  ];

  return (
    <>
      <RecordTable
        title={title}
        list={list}
        columns={allColumns}
        serialLabel={serialLabel}
        headerAction={headerAction}
        tableClassName={tableClassName}
        selection={
          selectable
            ? {
                selected,
                onChange: setSelected,
                rowLabel: (row) => `Select ${rowName(row)}`,
                allLabel: `Select all ${nouns.plural} on this page`,
              }
            : undefined
        }
      />
      {dialog}
    </>
  );
}
