// A leave request as the request lists show it (Leave Request 2.png and
// Student Leave Request 2.png): one select and one mapping, so the admin's
// Request Log and the student's own list write a row the same way.
import "server-only";
import { toIsoDate } from "@/lib/format";
import { formatLeaveRange } from "./rules";
import type { LeaveRequestRow } from "./schemas";

export const LEAVE_ROW_SELECT = {
  id: true,
  startDate: true,
  endDate: true,
  status: true,
  student: { select: { firstName: true, lastName: true } },
  leaveType: { select: { name: true } },
  requestedBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  attachmentFile: { select: { id: true, originalName: true } },
} as const;

type SelectedRow = {
  id: number;
  startDate: Date;
  endDate: Date;
  status: LeaveRequestRow["status"];
  student: { firstName: string; lastName: string };
  leaveType: { name: string };
  requestedBy: { name: string };
  approvedBy: { name: string } | null;
  attachmentFile: { id: number; originalName: string } | null;
};

export function toLeaveRow(row: SelectedRow): LeaveRequestRow {
  const startDate = toIsoDate(row.startDate);
  const endDate = toIsoDate(row.endDate);
  return {
    id: row.id,
    studentName: `${row.student.firstName} ${row.student.lastName}`,
    startDate,
    endDate,
    dates: formatLeaveRange(startDate, endDate),
    leaveType: row.leaveType.name,
    status: row.status,
    requestedBy: row.requestedBy.name,
    // Cleared while pending (BR-L4).
    approvedBy: row.approvedBy?.name ?? null,
    attachment: row.attachmentFile && {
      id: row.attachmentFile.id,
      name: row.attachmentFile.originalName,
    },
  };
}
