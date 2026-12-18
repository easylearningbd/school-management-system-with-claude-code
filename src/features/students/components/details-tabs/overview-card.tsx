import type { LucideIcon } from "lucide-react";
import { Card, CardHeader } from "@/components/shared/card";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { NOT_YET } from "./types";

// "Fees Overview", "Attendance Overview", "Leave Overview": a card of
// figure tiles above a tab's table. A tile whose module is not built yet
// (Fees, Leave) shows "—".

type OverviewCardProps = {
  title: string;
  tiles: readonly {
    label: string;
    icon: LucideIcon;
    /** The figure; "—" while its module is not built. */
    value?: number | string;
  }[];
};

export function OverviewCard({ title, tiles }: OverviewCardProps) {
  return (
    <Card>
      <CardHeader title={title} level={3} />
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
