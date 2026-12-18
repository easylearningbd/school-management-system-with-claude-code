import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import { cn } from "@/lib/utils";

// The card at the top of a homework's own pages (the student's S-06 page,
// the editors' Submissions page): its title, then label / value pairs,
// four to a row on wide screens; a wide one (the description) takes a row.

export type SummaryItem = {
  label: string;
  value: ReactNode;
  wide?: boolean;
};

export function HomeworkSummary({
  title,
  action,
  items,
}: {
  title: string;
  /** On the right of the title, e.g. the Type badge. */
  action?: ReactNode;
  items: readonly SummaryItem[];
}) {
  return (
    <Card>
      <CardHeader title={title} action={action} />
      <dl className="grid gap-x-6 gap-y-5 px-6 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              "flex min-w-0 flex-col gap-1",
              item.wide && "sm:col-span-2 lg:col-span-4",
            )}
          >
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="wrap-anywhere whitespace-pre-line text-heading">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
