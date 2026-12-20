// A-43 Fees Group: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees Group 2.png.
// Two panels, as A-40 Leave Type, with the Online Admission Fees flag.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  createFeesGroup,
  deleteFeesGroup,
  updateFeesGroup,
} from "@/features/fees/groups/actions";
import { FeesGroupManager } from "@/features/fees/groups/components/fees-group-manager";
import { listFeesGroups } from "@/features/fees/groups/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Fees Group" };

export default async function FeesGroupsPage({
  searchParams,
}: PageProps<"/admin/fees/groups">) {
  await requireRole("admin");
  const list = await listFeesGroups(await searchParams);
  return (
    <>
      <PageHeader
        title="Fees Group"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Group" },
        ]}
      />
      <FeesGroupManager
        list={list}
        actions={{
          create: createFeesGroup,
          update: updateFeesGroup,
          remove: deleteFeesGroup,
        }}
      />
    </>
  );
}
