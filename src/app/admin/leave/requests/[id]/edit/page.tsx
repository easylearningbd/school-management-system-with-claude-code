// A-42 Edit Leave Request: the add form, filled in (no design). An id that
// is not a request of the working session shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateLeaveRequest } from "@/features/leave/requests/actions";
import { LeaveRequestForm } from "@/features/leave/requests/components/leave-request-form";
import {
  getLeaveRequestForEdit,
  leaveRequestFormOptions,
} from "@/features/leave/requests/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Edit Leave Request" };

export default async function EditLeaveRequestPage({
  params,
}: PageProps<"/admin/leave/requests/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const request = await getLeaveRequestForEdit(id, session?.id ?? null);
  if (!request) notFound();
  const options = await leaveRequestFormOptions(session?.id ?? null, request);
  return (
    <LeaveRequestForm
      request={request}
      options={options}
      save={updateLeaveRequest.bind(null, request.id)}
    />
  );
}
