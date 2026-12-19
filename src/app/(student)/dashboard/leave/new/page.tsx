// S-08 Add Leave Request: PRD §4.5, Student Dashboard/Add Leave
// Request.png (Add Leave Request 2.png). For the signed-in student only,
// always Pending. Not enrolled: the message instead of the form.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { LEAVE_PATH } from "@/features/leave/entities";
import { LEAVE_MESSAGES as M } from "@/features/leave/rules";
import { createMyLeaveRequest } from "@/features/leave/student-leave/actions";
import { MyLeaveForm } from "@/features/leave/student-leave/components/my-leave-form";
import {
  getMyStudent,
  myLeaveTypes,
} from "@/features/leave/student-leave/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Add Leave Request" };

export default async function NewMyLeaveRequestPage() {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const me = session ? await getMyStudent(user.id, session.id) : null;
  if (!me?.enrolled) {
    return (
      <>
        <PageHeader
          title="Add Leave Request"
          breadcrumb={[
            { label: "Home", href: DASHBOARD_PATH.student },
            { label: "Leave Request", href: LEAVE_PATH.student.list },
            { label: "Add New" },
          ]}
        />
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      </>
    );
  }
  return (
    <MyLeaveForm
      request={null}
      leaveTypes={await myLeaveTypes()}
      save={createMyLeaveRequest}
    />
  );
}
