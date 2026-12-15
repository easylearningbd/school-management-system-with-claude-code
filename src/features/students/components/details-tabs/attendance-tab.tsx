import {
  CalendarDays,
  CircleCheckBig,
  CircleX,
  Clock,
  DoorOpen,
  SquareSplitHorizontal,
} from "lucide-react";
import { OverviewCard } from "./overview-card";
import { RecordsTable } from "./records-table";

// Attendance tab (Student Details Attendance.png). Empty until the
// Attendance module is built. Then the top Attendance card shows the
// percentage with 2 decimals ("87.69%"), not the design's 12 digits.
export function AttendanceTab() {
  return (
    <div className="flex flex-col gap-6">
      <OverviewCard
        title="Attendance Overview"
        tiles={[
          { label: "Total", icon: CalendarDays },
          { label: "Attended", icon: CircleCheckBig },
          { label: "Absent", icon: CircleX },
          { label: "Late", icon: Clock },
          { label: "Half", icon: SquareSplitHorizontal },
          { label: "Leave", icon: DoorOpen },
        ]}
      />
      <RecordsTable
        title="Attendance"
        columns={[
          { header: "Date" },
          { header: "Attendance" },
          { header: "Note" },
        ]}
      />
    </div>
  );
}
