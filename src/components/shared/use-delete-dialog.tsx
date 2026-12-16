"use client";

import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import type { RowId } from "@/components/shared/data-table";
import type { ActionResult } from "@/lib/action-result";
import type { RecordMessages } from "@/lib/record";

type Pending<Row extends { id: RowId }> =
  { kind: "one"; row: Row } | { kind: "many"; ids: Row["id"][] };

type DeleteDialogOptions<Row extends { id: RowId }> = {
  messages: RecordMessages;
  /** The first line of the dialog for one row, e.g. "“One” will be deleted." */
  describe: (row: Row) => string;
  /** The title for one row; "Delete this class?" by default. */
  title?: (row: Row) => string;
  remove: (id: unknown) => Promise<ActionResult>;
  removeMany?: (ids: unknown) => Promise<ActionResult<{ count: number }>>;
  /** The rows are gone: deleted now, or by someone else before. */
  onGone?: (ids: Row["id"][], kind: "one" | "many") => void;
};

/**
 * "Delete this class? This cannot be undone." for one row or the ticked
 * ones: asks, runs the server action, shows the toast. Render `dialog`.
 */
export function useDeleteDialog<Row extends { id: RowId }>({
  messages: m,
  describe,
  title,
  remove,
  removeMany,
  onGone,
}: DeleteDialogOptions<Row>): {
  askOne: (row: Row) => void;
  askMany: (ids: Row["id"][]) => void;
  deleting: boolean;
  dialog: ReactNode;
} {
  const [pending, setPending] = useState<Pending<Row> | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function confirm(): Promise<void> {
    if (!pending) return;
    setDeleting(true);
    try {
      const ids = pending.kind === "one" ? [pending.row.id] : pending.ids;
      let result: ActionResult<{ count: number }>;
      if (pending.kind === "one") {
        result = await remove(pending.row.id);
        if (result.ok) toast.success(m.deleted);
      } else if (removeMany) {
        result = await removeMany(pending.ids);
        if (result.ok) {
          toast.success(m.deletedMany(result.data?.count ?? ids.length));
        }
      } else {
        return;
      }
      if (!result.ok) toast.error(result.error);
      if (result.ok || result.code === "NOT_FOUND") onGone?.(ids, pending.kind);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(pending.kind === "one" ? m.deleteFailed : m.deleteManyFailed);
    } finally {
      setDeleting(false);
      setPending(null);
    }
  }

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={
        pending?.kind === "many"
          ? m.confirmDeleteMany(pending.ids.length)
          : pending?.kind === "one" && title
            ? title(pending.row)
            : m.confirmDelete
      }
      description={
        pending?.kind === "many"
          ? [m.willBeDeletedMany(pending.ids.length), m.cannotUndo]
          : pending?.kind === "one"
            ? [describe(pending.row), m.cannotUndo]
            : []
      }
      confirmLabel="Delete"
      busy={deleting}
      onConfirm={confirm}
      onClose={() => setPending(null)}
    />
  );

  return {
    askOne: (row) => setPending({ kind: "one", row }),
    askMany: (ids) => setPending({ kind: "many", ids }),
    deleting,
    dialog,
  };
}
