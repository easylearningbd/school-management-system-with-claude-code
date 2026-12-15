import {
  BadgeDollarSign,
  CircleCheckBig,
  Clock,
  Percent,
  TriangleAlert,
} from "lucide-react";
import { OverviewCard } from "./overview-card";
import { RecordsTable } from "./records-table";

// Fees tab (Student Details Fees.png). The Fees module is not built yet:
// the totals show "—" and the table is empty. With it, this tab lists the
// student's fees of the working session (DetailsTabProps.sessionId).
const RIGHT = "text-right";

export function FeesTab() {
  return (
    <div className="flex flex-col gap-6">
      <OverviewCard
        title="Fees Overview"
        tiles={[
          { label: "Total Fees", icon: BadgeDollarSign },
          { label: "Total Paid", icon: CircleCheckBig },
          { label: "Total Due", icon: Clock },
          { label: "Total Discount", icon: Percent },
          { label: "Total Fine", icon: TriangleAlert },
        ]}
      />
      <RecordsTable
        title="Fees"
        serialLabel="SL"
        tableClassName="min-w-275"
        columns={[
          { header: "Group" },
          { header: "Type" },
          { header: "Due Date" },
          { header: "Amount ($)", className: RIGHT },
          { header: "Discount ($)", className: RIGHT },
          { header: "Tax ($)", className: RIGHT },
          { header: "Payable ($)", className: RIGHT },
          { header: "Status" },
          { header: "Fine Type" },
          { header: "Percentage" },
          { header: "Fine ($)", className: RIGHT },
        ]}
      />
    </div>
  );
}
