// S-07/S-08 one of the student's own requests: a Pending one opens in the
// add form to be changed; a decided one is read-only (no design). Another
// student's request, another session's or an unknown id shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateMyLeaveRequest } from "@/features/leave/student-leave/actions";
import { MyLeaveForm } from "@/features/leave/student-leave/components/my-leave-form";
import { MyLeaveView } from "@/features/leave/student-leave/components/my-leave-view";
import {
  getMyLeaveRequest,
  getMyStudent,
  myLeaveTypes,
} from "@/features/leave/student-leave/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Leave Request" };

export default async function MyLeaveRequestPage({
  params,
}: PageProps<"/dashboard/leave/[id]">) {
  const { user } = await requireRole("student");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const me = session ? await getMyStudent(user.id, session.id) : null;
  if (!session || !me) notFound();
  const request = await getMyLeaveRequest(me.studentId, session.id, id);
  if (!request) notFound();
  if (request.status !== "PENDING") return <MyLeaveView request={request} />;
  return (
    <MyLeaveForm
      request={request}
      leaveTypes={await myLeaveTypes(request.leaveTypeId)}
      save={updateMyLeaveRequest.bind(null, request.id)}
    />
  );
}
