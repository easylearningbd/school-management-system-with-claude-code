import type { ReactNode } from "react";
import {
  Breadcrumb,
  type BreadcrumbItem,
} from "@/components/layout/breadcrumb";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** "Home > Page", under the title as in the screenshots. */
  breadcrumb?: readonly BreadcrumbItem[];
  /** Buttons on the right (wide screens) or under the title (phone). */
  actions?: ReactNode;
  compact?: boolean;
};

/** The page title block at the top of every signed-in page. */
export function PageHeader({
  title,
  description,
  breadcrumb,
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
        {breadcrumb ? <Breadcrumb items={breadcrumb} /> : null}
      </div>
      {actions}
    </div>
  );
}
