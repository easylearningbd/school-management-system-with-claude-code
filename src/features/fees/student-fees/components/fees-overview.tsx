import {
  BadgeDollarSign,
  CircleCheckBig,
  Clock,
  Percent,
  TriangleAlert,
} from "lucide-react";
import { OverviewCard } from "@/features/students/components/details-tabs/overview-card";
import { formatDollars } from "@/lib/money";
import type { FeeTotals } from "../rules";

// "Fees Overview" (Student Details Fees 2.png): the student's totals in the
// session, as dollars ("$1,575.00"). Student Details ▸ Fees and S-04.
export function FeesOverview({
  totals,
  level,
}: {
  totals: FeeTotals;
  /** 2 on S-04, directly under the page title. */
  level?: 2 | 3;
}) {
  return (
    <OverviewCard
      title="Fees Overview"
      level={level}
      tiles={[
        {
          label: "Total Fees",
          icon: BadgeDollarSign,
          value: formatDollars(totals.fees),
        },
        {
          label: "Total Paid",
          icon: CircleCheckBig,
          value: formatDollars(totals.paid),
        },
        { label: "Total Due", icon: Clock, value: formatDollars(totals.due) },
        {
          label: "Total Discount",
          icon: Percent,
          value: formatDollars(totals.discount),
        },
        {
          label: "Total Fine",
          icon: TriangleAlert,
          value: formatDollars(totals.fine),
        },
      ]}
    />
  );
}
