// Leave pages (PRD §4.3 Leave ▸, §4.5, §5): A-40 Leave Type, A-41/A-42 the
// Request Log with its Add and Edit pages, and S-07/S-08 the student's own
// requests under /dashboard (as the other student pages). Plain data, so
// the sidebar, the pages and client components can all use it.
import type { RecordNouns } from "@/lib/record";

export const LEAVE_PATH = {
  admin: {
    types: "/admin/leave/types",
    requests: "/admin/leave/requests",
    newRequest: "/admin/leave/requests/new",
  },
  student: {
    list: "/dashboard/leave",
    new: "/dashboard/leave/new",
  },
} as const;

/** A-42 Edit Leave Request. */
export function leaveRequestEditPath(id: number): string {
  return `${LEAVE_PATH.admin.requests}/${id}/edit`;
}

/** S-08 the student's own request: its edit form while Pending, else read-only. */
export function myLeaveRequestPath(id: number): string {
  return `${LEAVE_PATH.student.list}/${id}`;
}

export const LEAVE_TYPE_NOUNS: RecordNouns = {
  singular: "leave type",
  plural: "leave types",
  title: "Leave Type",
};

export const LEAVE_REQUEST_NOUNS: RecordNouns = {
  singular: "leave request",
  plural: "leave requests",
  title: "Leave Request",
};
