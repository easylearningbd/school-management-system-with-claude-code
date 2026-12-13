import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Buttons on the right (wide screens) or under the title (phone). */
  actions?: ReactNode;
  compact?: boolean;
};

/** The page title block at the top of every signed-in page. */
export function PageHeader({
  title,
  description,
  actions,
  compact = false,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-end justify-between",
        compact ? "gap-3" : "flex-wrap gap-4",
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-bold">{title}</h1>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions}
    </div>
  );
}
