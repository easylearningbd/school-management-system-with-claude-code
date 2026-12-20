import type { LucideIcon } from "lucide-react";
import { Card, CardHeader } from "@/components/shared/card";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { NOT_YET } from "./types";

// "Fees Overview", "Attendance Overview", "Leave Overview": a card of
// figure tiles above a tab's table (and above the student's own Fees
// table, S-04). A tile without a figure shows "—".

type OverviewCardProps = {
  title: string;
  tiles: readonly {
    label: string;
    icon: LucideIcon;
    /** The figure; "—" when there is none. */
    value?: number | string;
  }[];
  /** 3 inside a details page's card; 2 directly under a page title. */
  level?: 2 | 3;
};

export function OverviewCard({ title, tiles, level = 3 }: OverviewCardProps) {
  return (
    <Card>
      <CardHeader title={title} level={level} />
      <div className="p-6">
        <StatGrid>
          {tiles.map((tile) => (
            <StatCard
              key={tile.label}
              label={tile.label}
              value={String(tile.value ?? NOT_YET)}
              icon={tile.icon}
              footer=""
            />
          ))}
        </StatGrid>
      </div>
    </Card>
  );
}
