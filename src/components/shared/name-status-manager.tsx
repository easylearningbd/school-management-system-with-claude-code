"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { NameStatusForm } from "@/components/shared/name-status-form";
import { StatusPill } from "@/components/shared/status-pill";
import { TablePagination } from "@/components/shared/table-pagination";
import { TwoPanelPage } from "@/components/shared/two-panel-page";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import type { ActionResult } from "@/lib/action-result";
import {
  nameStatusMessages,
  type NameStatusNouns,
  type NameStatusRow,
} from "@/lib/name-status";
import { firstSerial, type ListPage } from "@/lib/pagination";

// A two-panel name + status page (A-02 Class, A-03 Section, A-04 Shift):
// the Add / Edit form, the table with its row actions and checkboxes, and the
// delete confirmation. The server actions come in as props, so each page
// passes its own and this file knows no table.

export type NameStatusActions = {
  create: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  update: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  remove: (id: unknown) => Promise<ActionResult>;
  /** Bulk delete. With it the table gets row checkboxes (as designed for
   * Class and Section, not Shift). */
  removeMany?: (ids: unknown) => Promise<ActionResult<{ count: number }>>;
};

type NameStatusManagerProps = {
  nouns: NameStatusNouns;
  list: ListPage<NameStatusRow>;
  actions: NameStatusActions;
};

type PendingDelete =
  { kind: "one"; row: NameStatusRow } | { kind: "many"; ids: number[] };

const NONE: ReadonlySet<number> = new Set();

export function NameStatusManager({
  nouns,
  list,
  actions,
}: NameStatusManagerProps) {
  const m = nameStatusMessages(nouns);
  const tableTitleId = useId();
  const [editing, setEditing] = useState<NameStatusRow | null>(null);
  const [pending, setPending] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  async function confirmDelete(): Promise<void> {
    if (!pending) return;
    setDeleting(true);
    try {
      const ids = pending.kind === "one" ? [pending.row.id] : pending.ids;
      let result: ActionResult<{ count: number }>;
      if (pending.kind === "one") {
        result = await actions.remove(pending.row.id);
        if (result.ok) toast.success(m.deleted);
      } else if (actions.removeMany) {
        result = await actions.removeMany(pending.ids);
        if (result.ok) {
          toast.success(m.deletedMany(result.data?.count ?? ids.length));
        }
      } else {
        return;
      }
      if (!result.ok) toast.error(result.error);
      // Deleted now or before: either way these rows are gone.
      if (result.ok || result.code === "NOT_FOUND") {
        if (pending.kind === "many") setTicked(NONE);
        if (editing && ids.includes(editing.id)) setEditing(null);
      }
    } catch {
      toast.error(pending.kind === "one" ? m.deleteFailed : m.deleteManyFailed);
    } finally {
      setDeleting(false);
      setPending(null);
    }
  }

  const columns: DataTableColumn<NameStatusRow>[] = [
    {
      key: "name",
      header: "Name",
      rowHeader: true,
      className: "w-[34%] wrap-anywhere",
      cell: (row) => row.name,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusPill status={row.status} />,
    },
    {
      key: "action",
      header: "Action",
      className: "w-32 text-right",
      cell: (row) => (
        <div className="inline-flex items-center gap-2">
          <IconButton
            label={`Edit ${row.name}`}
            icon={<Icon icon={Pencil} size={16} />}
            disabled={deleting}
            onClick={() => setEditing(row)}
          />
          <IconButton
            label={`Delete ${row.name}`}
            tone="danger"
            icon={<Icon icon={Trash2} size={16} />}
            disabled={deleting}
            onClick={() => setPending({ kind: "one", row })}
          />
        </div>
      ),
    },
  ];

  const selectable = actions.removeMany !== undefined;

  return (
    <>
      <TwoPanelPage
        aside={
          <NameStatusForm
            // A new form per record, so its fields start from that record.
            key={editing?.id ?? "new"}
            nouns={nouns}
            editing={editing}
            onCreate={actions.create}
            onUpdate={actions.update}
            onExitEdit={() => setEditing(null)}
          />
        }
      >
        <Card>
          <CardHeader
            title={nouns.title}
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
                      onClick={() =>
                        setPending({ kind: "many", ids: [...ticked] })
                      }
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
            columns={columns}
            rows={list.rows}
            firstSerial={firstSerial(list.page, list.perPage)}
            highlightedId={editing?.id}
            selection={
              selectable
                ? {
                    selected: ticked,
                    onChange: setTicked,
                    rowLabel: (row) => `Select ${row.name}`,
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

      <ConfirmDialog
        open={pending !== null}
        title={
          pending?.kind === "many"
            ? m.confirmDeleteMany(pending.ids.length)
            : m.confirmDelete
        }
        description={
          pending?.kind === "many"
            ? [m.willBeDeletedMany(pending.ids.length), m.cannotUndo]
            : pending?.kind === "one"
              ? [m.willBeDeleted(pending.row.name), m.cannotUndo]
              : []
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPending(null)}
      />
    </>
  );
}
