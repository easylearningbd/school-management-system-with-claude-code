"use client";

import { Send, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

// Confirm delete (confirm-delete-dialog.html, PRD §8.4). A native modal
// <dialog>: the browser traps focus, closes it on Esc and draws the backdrop.
// Focus starts on Cancel, the safe choice. While the delete runs, nothing
// closes it. kind="confirm" is the same dialog for a step that can't be
// undone but deletes nothing (a homework submitted once): the primary
// colour and a send icon instead of the red trash.

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  /** What will be lost, one paragraph per line. */
  description: readonly string[];
  confirmLabel: string;
  /** The delete is running: the confirm button spins, nothing closes. */
  busy: boolean;
  /** A delete (the default) or another final step. */
  kind?: "delete" | "confirm";
  /** The confirm button's text while busy; "Deleting…" by default. */
  busyLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy,
  kind = "delete",
  busyLabel = "Deleting…",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const confirming = kind === "confirm";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      // Esc: close through React state, never behind its back.
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="m-auto w-115 max-w-[calc(100%-2rem)] rounded-xl border border-border bg-popover p-0 text-foreground shadow-xl backdrop:bg-slate-950/60"
    >
      <div className="flex items-start gap-4 px-6 pt-6 pb-4">
        <span
          aria-hidden="true"
          className={
            confirming
              ? "inline-flex size-10 flex-none items-center justify-center rounded-full bg-primary-soft text-primary"
              : "inline-flex size-10 flex-none items-center justify-center rounded-full bg-danger-bg text-danger-text"
          }
        >
          <Icon icon={confirming ? Send : Trash2} />
        </span>
        <h2
          id={titleId}
          className="min-w-0 flex-1 self-center text-lg font-semibold"
        >
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          disabled={busy}
          onClick={close}
          className="-mt-2 -mr-2 inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        >
          <Icon icon={X} />
        </button>
      </div>
      <div id={descriptionId} className="flex flex-col gap-2 px-6 pb-6">
        {description.map((line, index) => (
          <p
            key={line}
            className={
              index === description.length - 1 && description.length > 1
                ? "text-sm text-muted-foreground"
                : "text-sm"
            }
          >
            {line}
          </p>
        ))}
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
        <Button
          ref={cancelRef}
          variant="outline"
          disabled={busy}
          onClick={close}
        >
          Cancel
        </Button>
        <Button
          variant={confirming ? "primary" : "destructive"}
          icon={<Icon icon={confirming ? Send : Trash2} size={16} />}
          loading={busy}
          loadingText={busyLabel}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
