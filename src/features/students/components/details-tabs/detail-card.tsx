import { Card, CardHeader } from "@/components/shared/card";
import { cn } from "@/lib/utils";
import { NA } from "./types";

// A card of label / value pairs (Student Details Profile.png): "Personal
// Details" with the name under it, then Name, Admission Number… An empty
// value shows "N/A".

export type DetailItem = {
  label: string;
  value: string | null;
  /** Spans both columns, e.g. an address. */
  wide?: boolean;
};

type DetailCardProps = {
  title: string;
  subtitle?: string;
  items: readonly DetailItem[];
  /** Two columns from small screens up (Profile), or one (Guardian). */
  columns?: 1 | 2;
};

export function DetailCard({
  title,
  subtitle,
  items,
  columns = 2,
}: DetailCardProps) {
  // Titles are unique on a tab, so they make the heading ids.
  const titleId = `detail-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <Card aria-labelledby={titleId}>
      <CardHeader
        title={title}
        titleId={titleId}
        description={subtitle}
        level={3}
      />
      <dl
        className={cn(
          "grid gap-x-6 gap-y-5 px-6 py-5",
          columns === 2 && "sm:grid-cols-2",
        )}
      >
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              "flex min-w-0 flex-col gap-1",
              item.wide && columns === 2 && "sm:col-span-2",
            )}
          >
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="wrap-anywhere text-heading">{item.value || NA}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
