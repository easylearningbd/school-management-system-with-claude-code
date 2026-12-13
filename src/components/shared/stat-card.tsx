import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/shared/card";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: string;
  /** A caption string, or a node such as a Badge. */
  footer: ReactNode;
  /** Shown on wide screens only; the phone layout has no icon. */
  icon?: LucideIcon;
  compact?: boolean;
};

/** A KPI tile: label, big number and a one-line footer. */
export function StatCard({
  label,
  value,
  footer,
  icon,
  compact = false,
}: StatCardProps) {
  const number = (
    <p className="font-display text-3xl font-bold tracking-[-0.01em] text-heading tabular-nums">
      {value}
    </p>
  );
  return (
    <Card>
      <div className={cn("flex flex-col gap-2", compact ? "p-4" : "px-6 py-5")}>
        <p
          className={cn(
            "text-sm font-medium text-muted-foreground",
            compact && "min-h-10",
          )}
        >
          {label}
        </p>
        {compact || !icon ? (
          number
        ) : (
          <div className="flex items-center justify-between gap-3">
            {number}
            <span
              aria-hidden="true"
              className="inline-flex size-10 flex-none items-center justify-center rounded-lg bg-primary-soft text-link"
            >
              <Icon icon={icon} />
            </span>
          </div>
        )}
        <div className="flex min-h-[22px] items-center">
          {typeof footer === "string" ? (
            <span className="text-xs text-muted-foreground">{footer}</span>
          ) : (
            footer
          )}
        </div>
      </div>
    </Card>
  );
}

/** The KPI row: as many 220px+ columns as fit, or two columns on a phone. */
export function StatGrid({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid",
        compact
          ? "grid-cols-2 gap-3"
          : "grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-6",
      )}
    >
      {children}
    </div>
  );
}
