// A-40 Leave Type: PRD §4.3 Leave, Admin Dashboard/Leave Type 2.png. Two
// panels, as A-49 Department, with a Description instead of a manager.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  createLeaveType,
  deleteLeaveType,
  updateLeaveType,
} from "@/features/leave/types/actions";
import { LeaveTypeManager } from "@/features/leave/types/components/leave-type-manager";
import { listLeaveTypes } from "@/features/leave/types/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Leave Type" };

export default async function LeaveTypesPage({
  searchParams,
}: PageProps<"/admin/leave/types">) {
  await requireRole("admin");
  const list = await listLeaveTypes(await searchParams);
  return (
    <>
      <PageHeader
        title="Leave Type"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Leave Type" },
        ]}
      />
      <LeaveTypeManager
        list={list}
        actions={{
          create: createLeaveType,
          update: updateLeaveType,
          remove: deleteLeaveType,
        }}
      />
    </>
  );
}
