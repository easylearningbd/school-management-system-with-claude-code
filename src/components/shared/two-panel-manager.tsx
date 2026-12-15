"use client";

import { Trash2 } from "lucide-react";
import { Fragment, useId, useState, type ReactNode } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { TablePagination } from "@/components/shared/table-pagination";
import { TwoPanelPage } from "@/components/shared/two-panel-page";
import { useDeleteDialog } from "@/components/shared/use-delete-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/action-result";
import { firstSerial, type ListPage } from "@/lib/pagination";
import { recordMessages, type RecordNouns } from "@/lib/record";

// A two-panel setup page (Class.png, Class Room.png): the Add / Edit form on
// the left, the table with its row actions (and optional checkboxes) on the
// right, and the delete confirmation. Each page brings its columns, its form
// and its server actions, so this file knows no table.

export type TwoPanelForm<Row> = {
  /** The row open for editing, or null for the Add form. */
  editing: Row | null;
  /** Back to the Add form: after an update, on Cancel, or when the row is gone. */
  exitEdit: () => void;
};

type TwoPanelManagerProps<Row extends { id: number }> = {
  nouns: RecordNouns;
  /** The list card's title, when it isn't nouns.title ("Category List"). */
  listTitle?: string;
  /** The serial column's header, when it isn't "Sr No". */
  serialLabel?: string;
  list: ListPage<Row>;
  /** The data columns; Action (edit, delete) is added at the end. */
  columns: readonly DataTableColumn<Row>[];
  /** How a row is named in buttons and the dialog: "One", "101". */
  rowName: (row: Row) => string;
  remove: (id: unknown) => Promise<ActionResult>;
  /** Bulk delete. With it the table gets row checkboxes (as designed for
   * Class and Section, not Shift or Class Room). */
  removeMany?: (ids: unknown) => Promise<ActionResult<{ count: number }>>;
  /** The left card. It is made anew for each row (and for Add). */
  form: (form: TwoPanelForm<Row>) => ReactNode;
};

const NONE: ReadonlySet<number> = new Set();

export function TwoPanelManager<Row extends { id: number }>({
  nouns,
  listTitle = nouns.title,
  serialLabel,
  list,
  columns,
  rowName,
  remove,
  removeMany,
  form,
}: TwoPanelManagerProps<Row>) {
  const m = recordMessages(nouns);
  const tableTitleId = useId();
  const [editing, setEditing] = useState<Row | null>(null);

  // Ticks belong to the page they were made on: another page or page size
  // forgets them, so a Delete Selected never covers rows out of sight. Rows
  // that are gone (deleted, or moved to another page) drop out of them too.
  const pageKey = `${list.page}:${list.perPage}`;
  const [ticks, setTicks] = useState({ pageKey, ids: NONE });
  if (ticks.pageKey !== pageKey) setTicks({ pageKey, ids: NONE });
  const ticked: ReadonlySet<number> =
    ticks.pageKey === pageKey
      ? new Set(list.rows.filter((r) => ticks.ids.has(r.id)).map((r) => r.id))
      : NONE;
  const setTicked = (ids: ReadonlySet<number>) => setTicks({ pageKey, ids });

  const { askOne, askMany, deleting, dialog } = useDeleteDialog<Row>({
    messages: m,
    describe: (row) => m.willBeDeleted(rowName(row)),
    remove,
    removeMany,
    onGone: (ids, kind) => {
      if (kind === "many") setTicked(NONE);
      if (editing && ids.includes(editing.id)) setEditing(null);
    },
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
          edit={{ onClick: () => setEditing(row) }}
          onDelete={() => askOne(row)}
          disabled={deleting}
        />
      ),
    },
  ];

  const selectable = removeMany !== undefined;

  return (
    <>
      <TwoPanelPage
        aside={
          // A new form per row, so its fields start from that row.
          <Fragment key={editing?.id ?? "new"}>
            {form({ editing, exitEdit: () => setEditing(null) })}
          </Fragment>
        }
      >
        <Card>
          <CardHeader
            title={listTitle}
            titleId={tableTitleId}
            action={
              selectable ? (
                // Kept at the button's height, so ticking a row doesn't
                // push the table down.
                <div className="flex min-h-8 items-center">
                  {ticked.size > 0 ? (
                    <Button
                      variant="danger"
                      size="sm"
                      icon={<Icon icon={Trash2} size={16} />}
                      disabled={deleting}
                      onClick={() => askMany([...ticked])}
                    >
                      {m.deleteSelected(ticked.size)}
                    </Button>
                  ) : null}
                </div>
              ) : null
            }
          />
          <DataTable
            labelledBy={tableTitleId}
            columns={allColumns}
            rows={list.rows}
            firstSerial={firstSerial(list.page, list.perPage)}
            serialLabel={serialLabel}
            highlightedId={editing?.id}
            selection={
              selectable
                ? {
                    selected: ticked,
                    onChange: setTicked,
                    rowLabel: (row) => `Select ${rowName(row)}`,
                    allLabel: `Select all ${nouns.plural} on this page`,
                  }
                : undefined
            }
            footer={
              <TablePagination
                page={list.page}
                perPage={list.perPage}
                pageCount={list.pageCount}
              />
            }
          />
        </Card>
      </TwoPanelPage>
      {dialog}
    </>
  );
}
