// A-42 Leave Request add: PRD §4.3 Leave, Admin Dashboard/Leave Request
// add.png (Leave Request Add 2.png). For a student of the working session.
import type { Metadata } from "next";
import { createLeaveRequest } from "@/features/leave/requests/actions";
import { LeaveRequestForm } from "@/features/leave/requests/components/leave-request-form";
import { leaveRequestFormOptions } from "@/features/leave/requests/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Add Leave Request" };

export default async function NewLeaveRequestPage() {
  await requireRole("admin");
  const session = await getWorkingSession();
  const options = await leaveRequestFormOptions(session?.id ?? null);
  return (
    <LeaveRequestForm
      request={null}
      options={options}
      save={createLeaveRequest}
    />
  );
}
