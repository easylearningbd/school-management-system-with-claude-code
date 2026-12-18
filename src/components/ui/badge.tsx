import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Status badge: docs/design/system/components (Badges). A pill with a 6px dot.
const TONES = {
  success: {
    pill: "border-success-border bg-success-bg text-success-text",
    dot: "bg-success",
  },
  warning: {
    pill: "border-warning-border bg-warning-bg text-warning-text",
    dot: "bg-warning",
  },
  danger: {
    pill: "border-danger-border bg-danger-bg text-danger-text",
    dot: "bg-danger",
  },
  info: {
    pill: "border-info-border bg-info-bg text-info-text",
    dot: "bg-info",
  },
  neutral: {
    pill: "border-border bg-muted text-foreground",
    dot: "bg-muted-foreground",
  },
  // The brand colour, e.g. a Quiz homework's type (Homework 2.png).
  primary: {
    pill: "border-primary/30 bg-primary-soft text-primary",
    dot: "bg-primary",
  },
} as const;

export type BadgeTone = keyof typeof TONES;

type BadgeProps = {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
  /** The 6px dot; the session switcher's tags have none. */
  dot?: boolean;
  /** Another colour for the dot, e.g. the Exam pill's dark dot. */
  dotClassName?: string;
};

export function Badge({
  tone,
  children,
  className,
  dot = true,
  dotClassName,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-full border px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone].pill,
        className,
      )}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 flex-none rounded-full",
            TONES[tone].dot,
            dotClassName,
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

/** Small neutral label with no dot, e.g. the role next to a user's name. */
export function Chip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border border-border bg-secondary px-2 text-xs font-medium whitespace-nowrap text-secondary-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}
