import {
  CalendarDays,
  CircleCheckBig,
  CircleX,
  Clock,
  DoorOpen,
  SquareSplitHorizontal,
} from "lucide-react";
import {
  studentAttendanceHistory,
  studentAttendanceSummary,
} from "@/features/attendance/history";
import { attendedDays, countedDays } from "@/features/attendance/rules";
import { AttendanceTable } from "./attendance-table";
import { OverviewCard } from "./overview-card";
import type { DetailsTabProps } from "./types";

// Attendance tab (A-55, T-18; Student Details Attendance 2.png): the
// student's daily attendance in the working session (OQ-39). Total counts
// the days with a record but Holiday and Leave (as the percentage does,
// OQ-22); Attended is Present + Late + Half Day; Leave counts the Leave
// records (approved leave, BR-T5). Then the records, newest first, a
// Holiday listed as "Holiday".
export async function AttendanceTab({
  studentId,
  sessionId,
  page,
}: DetailsTabProps) {
  const [{ counts }, history] = await Promise.all([
    studentAttendanceSummary(studentId, sessionId),
    studentAttendanceHistory(studentId, sessionId, page),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <OverviewCard
        title="Attendance Overview"
        tiles={[
          { label: "Total", icon: CalendarDays, value: countedDays(counts) },
          {
            label: "Attended",
            icon: CircleCheckBig,
            value: attendedDays(counts),
          },
          { label: "Absent", icon: CircleX, value: counts.ABSENT },
          { label: "Late", icon: Clock, value: counts.LATE },
          {
            label: "Half",
            icon: SquareSplitHorizontal,
            value: counts.HALF_DAY,
          },
          { label: "Leave", icon: DoorOpen, value: counts.LEAVE },
        ]}
      />
      <AttendanceTable page={history} />
    </div>
  );
}
