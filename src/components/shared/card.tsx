import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { UnavailableLink } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

// Cards as the dashboard screens draw them. "compact" is the phone layout:
// 16px padding and no header action.

type CardProps = {
  children: ReactNode;
  className?: string;
  "aria-labelledby"?: string;
};

export function Card({ children, className, ...props }: CardProps) {
  return (
    <section
      {...props}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card",
        className,
      )}
    >
      {children}
    </section>
  );
}

type CardHeaderProps = {
  title: string;
  /** The title's id, so a form or table can be named by it. */
  titleId?: string;
  description?: ReactNode;
  /** A link to the full page, or a button, shown on the right. */
  action?: ReactNode;
  compact?: boolean;
  /** h2 by default; h3 for a card inside another card's section. */
  level?: 2 | 3;
};

export function CardHeader({
  title,
  titleId,
  description,
  action,
  compact = false,
  level = 2,
}: CardHeaderProps) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <header
      className={cn(
        // Wraps on a phone, so an action such as a search box goes below.
        "flex flex-wrap items-center justify-between gap-4 border-b border-border",
        compact ? "p-4" : "px-6 py-5",
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <Heading id={titleId} className="text-lg font-semibold">
          {title}
        </Heading>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

/** A card header link to a page that is not built yet. */
export function CardAction({ children }: { children: ReactNode }) {
  return (
    <UnavailableLink className="inline-flex min-h-10 items-center gap-1 text-sm font-medium whitespace-nowrap text-link">
      {children}
    </UnavailableLink>
  );
}

/** The phone layout's "All … →" link under a list. */
export function CardFooterAction({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-center border-t border-border px-4 py-1.5">
      <UnavailableLink className="inline-flex min-h-10 items-center gap-1 text-sm font-medium whitespace-nowrap text-link">
        {children}
        <Icon icon={ArrowRight} size={16} />
      </UnavailableLink>
    </div>
  );
}
