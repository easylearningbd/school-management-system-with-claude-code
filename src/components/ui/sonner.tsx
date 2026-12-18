"use client";

import {
  CircleAlert,
  CircleCheck,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { toast as sonner, Toaster as SonnerToaster } from "sonner";
import { cn } from "@/lib/utils";

// Toasts: docs/design/screens/success-toast.html. Sonner places, stacks,
// times and announces them; the card itself is drawn here, as in the design.
// No theme switch yet, so there is no next-themes wiring.

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      // Toasts are never part of a printout.
      className="print:hidden"
      offset={24}
      mobileOffset={16}
      // Unstyled toasts shrink to their content; the design's are 380px.
      // On phones sonner's own rule makes them full width instead.
      toastOptions={{ unstyled: true, className: "w-(--width)" }}
      style={{ "--width": "380px" } as CSSProperties}
    />
  );
}

const TONES: Record<
  "success" | "error" | "info",
  { Icon: LucideIcon; color: string }
> = {
  success: { Icon: CircleCheck, color: "text-success" },
  error: { Icon: CircleAlert, color: "text-danger" },
  // A note, nothing went wrong (Marks Register: "Marks for English are
  // already entered. You are editing them now.").
  info: { Icon: Info, color: "text-info" },
};

type ToastCardProps = {
  tone: keyof typeof TONES;
  title: string;
  description?: string;
  onDismiss: () => void;
};

function ToastCard({ tone, title, description, onDismiss }: ToastCardProps) {
  const { Icon, color } = TONES[tone];
  return (
    <div
      data-tone={tone}
      className="flex w-full items-start gap-3 rounded-xl border border-border bg-popover p-4 shadow-lg"
    >
      <Icon
        className={cn("size-5 flex-none", color)}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-semibold text-heading">{title}</p>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-mt-1 -mr-1 inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none"
      >
        <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

function show(
  tone: ToastCardProps["tone"],
  title: string,
  description?: string,
) {
  return sonner.custom((id) => (
    <ToastCard
      tone={tone}
      title={title}
      description={description}
      onDismiss={() => sonner.dismiss(id)}
    />
  ));
}

export const toast = {
  success: (title: string, description?: string) =>
    show("success", title, description),
  error: (title: string, description?: string) =>
    show("error", title, description),
  info: (title: string, description?: string) =>
    show("info", title, description),
};
