import { CircleCheckBig, CircleX, Clock, FileText } from "lucide-react";
import {
  studentLeaveHistory,
  studentLeaveSummary,
} from "@/features/leave/history";
import { LeaveTable } from "./leave-table";
import { OverviewCard } from "./overview-card";
import type { DetailsTabProps } from "./types";

// Leave tab (A-55, T-18; Student Details Leave 2.png): the student's leave
// requests in the working session, counted by status, then the requests,
// newest first. Teachers see it read-only, like admins: requests are
// changed in the Request Log (admins) or by the student (S-08).
export async function LeaveTab({
  studentId,
  sessionId,
  page,
}: DetailsTabProps) {
  const [summary, history] = await Promise.all([
    studentLeaveSummary(studentId, sessionId),
    studentLeaveHistory(studentId, sessionId, page),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <OverviewCard
        title="Leave Overview"
        tiles={[
          { label: "Total Request", icon: FileText, value: summary.total },
          {
            label: "Approved",
            icon: CircleCheckBig,
            value: summary.approved,
          },
          { label: "Pending", icon: Clock, value: summary.pending },
          { label: "Rejected", icon: CircleX, value: summary.rejected },
        ]}
      />
      <LeaveTable page={history} />
    </div>
  );
}
