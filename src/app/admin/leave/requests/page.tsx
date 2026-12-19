// A-41 Leave Request list ("Request Log"): PRD §4.3 Leave, Admin
// Dashboard/Leave Request.png (Leave Request 2.png). The working session's
// requests, newest first. Admin only: teachers have no leave pages (OQ-22).
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { LEAVE_PATH } from "@/features/leave/entities";
import { deleteLeaveRequest } from "@/features/leave/requests/actions";
import { LeaveRequestList } from "@/features/leave/requests/components/leave-request-list";
import { listLeaveRequests } from "@/features/leave/requests/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Leave Request" };

export default async function LeaveRequestsPage({
  searchParams,
}: PageProps<"/admin/leave/requests">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const list = await listLeaveRequests(session?.id ?? null, await searchParams);
  return (
    <>
      <PageHeader
        title="Leave Request"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Leave Request" },
        ]}
        actions={
          <ButtonLink
            href={LEAVE_PATH.admin.newRequest}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Leave Request
          </ButtonLink>
        }
      />
      <LeaveRequestList list={list} remove={deleteLeaveRequest} />
    </>
  );
}
