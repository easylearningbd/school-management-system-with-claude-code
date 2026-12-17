"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

// An information modal (Subject Assign View.png): a title with an X, the
// content, and Close at the bottom right. A native modal <dialog>, like
// ConfirmDialog: the browser traps focus and closes it on Esc; a click on the
// backdrop closes it too. Focus goes back to what opened it. A form dialog
// (the class routine period) adds a subtitle and its own buttons.

type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The dialog's width, e.g. "w-[860px]". */
  className?: string;
  /** A line under the title. */
  description?: string;
  /** The bottom bar's buttons, in place of Close. */
  footer?: ReactNode;
};

export function Dialog({
  open,
  title,
  onClose,
  children,
  className,
  description,
  footer,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const active = document.activeElement;
      openerRef.current = active instanceof HTMLElement ? active : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      openerRef.current?.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Esc: close through React state, never behind its back.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "m-auto max-w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-border bg-popover p-0 text-foreground shadow-xl backdrop:bg-slate-950/60",
        className,
      )}
    >
      <div className="flex items-center gap-4 px-6 pt-5 pb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold text-heading">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex size-9 flex-none cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none"
        >
          <Icon icon={X} />
        </button>
      </div>
      {open ? children : null}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/50 px-6 py-4">
        {footer ?? (
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        )}
      </div>
    </dialog>
  );
}
