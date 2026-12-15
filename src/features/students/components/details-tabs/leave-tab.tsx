import { CircleCheckBig, CircleX, Clock, FileText } from "lucide-react";
import { OverviewCard } from "./overview-card";
import { RecordsTable } from "./records-table";

// Leave tab (Student Details Leave.png). Empty until the Leave module is
// built.
export function LeaveTab() {
  return (
    <div className="flex flex-col gap-6">
      <OverviewCard
        title="Leave Overview"
        tiles={[
          { label: "Total Request", icon: FileText },
          { label: "Approved", icon: CircleCheckBig },
          { label: "Pending", icon: Clock },
          { label: "Rejected", icon: CircleX },
        ]}
      />
      <RecordsTable
        title="Leave requests"
        tableClassName="min-w-200"
        columns={[
          { header: "Date" },
          { header: "Type" },
          { header: "Days", className: "text-center" },
          { header: "Status" },
          { header: "Request By" },
          { header: "Approved By" },
        ]}
      />
    </div>
  );
}
