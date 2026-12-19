// S-07 Leave Request list: PRD §4.5, Student Dashboard/Leave Request.png
// (Student Leave Request 2.png). The student's own requests in the current
// session, newest first; the student comes from the session, never the URL
// (CLAUDE.md §6). Not enrolled: the message, and no Add.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { LEAVE_PATH } from "@/features/leave/entities";
import { LEAVE_MESSAGES as M } from "@/features/leave/rules";
import { deleteMyLeaveRequest } from "@/features/leave/student-leave/actions";
import { MyLeaveList } from "@/features/leave/student-leave/components/my-leave-list";
import {
  getMyStudent,
  listMyLeaveRequests,
} from "@/features/leave/student-leave/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Leave Request" };

export default async function MyLeaveRequestsPage({
  searchParams,
}: PageProps<"/dashboard/leave">) {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  const me = session ? await getMyStudent(user.id, session.id) : null;
  const enrolled = session !== null && me !== null && me.enrolled;
  const header = (
    <PageHeader
      title="Leave Request"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.student },
        { label: "Leave Request" },
      ]}
      actions={
        enrolled ? (
          <ButtonLink
            href={LEAVE_PATH.student.new}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Leave Request
          </ButtonLink>
        ) : undefined
      }
    />
  );
  if (!enrolled) {
    return (
      <>
        {header}
        <Card>
          <EmptyState title={M.notEnrolled} message="" />
        </Card>
      </>
    );
  }
  const list = await listMyLeaveRequests(
    me.studentId,
    session.id,
    await searchParams,
  );
  return (
    <>
      {header}
      <MyLeaveList list={list} remove={deleteMyLeaveRequest} />
    </>
  );
}
