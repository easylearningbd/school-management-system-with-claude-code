import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Small pieces the three dashboards share: chart legends, card bodies, rows
// of cards and the summary tables.

/** A square colour key ("Present", "Paid"). */
export function LegendSquare({
  color,
  children,
}: {
  color: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-foreground">
      <span
        aria-hidden="true"
        className={cn("size-2.5 flex-none rounded-[3px]", color)}
      />
      {children}
    </span>
  );
}

/** A line colour key for line charts; dashed for the second series. */
export function LegendLine({
  color,
  dashed = false,
  children,
}: {
  color: string;
  dashed?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-foreground">
      <svg
        width="18"
        height="10"
        viewBox="0 0 18 10"
        aria-hidden="true"
        className="block flex-none"
      >
        <line
          x1="1"
          y1="5"
          x2="17"
          y2="5"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={dashed ? "4 3" : undefined}
          className={color}
        />
      </svg>
      {children}
    </span>
  );
}

export function Legend({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {children}
    </div>
  );
}

/** Padding and spacing inside a chart card. */
export function ChartBody({
  children,
  compact = false,
  className,
}: {
  children: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col",
        compact ? "gap-3 p-4" : "gap-4 p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A line such as "$680,100 collected so far this session". */
export function ChartSummary({
  figure,
  children,
}: {
  figure: string;
  children: ReactNode;
}) {
  return (
    <p className="text-sm text-muted-foreground">
      <span className="font-semibold text-heading tabular-nums">{figure}</span>{" "}
      {children}
    </p>
  );
}

/** A row of cards that wraps on narrow screens. */
export function CardRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-stretch gap-6">{children}</div>;
}

/** A column in a CardRow; basis is the design's flex value, e.g. "flex-[8_1_480px]". */
export function CardColumn({
  basis,
  children,
}: {
  basis: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-6", basis)}>{children}</div>
  );
}

// Summary tables (".t" in the designs): header and cells padded 16px (12px
// when compact), the outer columns 24px (20px), rows ruled except the last.
export function SummaryTable({
  minWidth,
  children,
}: {
  minWidth: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table
        className={cn("w-full border-separate border-spacing-0", minWidth)}
      >
        {children}
      </table>
    </div>
  );
}

export function headCell(compact = false) {
  return cn(
    // content-box as in the designs: 44px plus the 1px rule.
    "box-content h-11 border-b border-border bg-card text-left align-middle text-sm font-medium whitespace-nowrap text-muted-foreground",
    compact ? "px-3 first:pl-5 last:pr-5" : "px-4 first:pl-6 last:pr-6",
  );
}

export function bodyCell(compact = false, padY = "py-2.5") {
  return cn(
    "border-b border-border text-left align-middle font-normal [tr:last-child>&]:border-b-0",
    padY,
    compact ? "px-3 first:pl-5 last:pr-5" : "px-4 first:pl-6 last:pr-6",
  );
}

/** A list item in the phone layouts: ruled from the one above. */
export function ListItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 px-4 py-3 [&+&]:border-t [&+&]:border-border",
        className,
      )}
    >
      {children}
    </li>
  );
}
