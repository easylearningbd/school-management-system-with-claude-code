"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  /** The dialog's accessible name. */
  label: string;
  children: ReactNode;
  /** Where the panel sits inside the full-screen dialog. */
  className?: string;
};

/**
 * A modal panel on a native <dialog>: the browser traps focus, makes the page
 * behind it inert and closes it on Escape. A click on the dim layer closes it.
 */
export function Sheet({
  open,
  onClose,
  label,
  children,
  className,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The page behind a modal dialog still scrolls; hold it while open.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/60"
        onClick={onClose}
      />
      <div className={cn("absolute", className)}>{children}</div>
    </dialog>
  );
}
