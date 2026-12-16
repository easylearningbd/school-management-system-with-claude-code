// A-47 Staff list: PRD §4.3 Staff Manage ▸, Admin Dashboard/Staff 2.png.
// Every teacher user, newest first, with or without a staff row; ?role=,
// ?department=, ?designation= and ?q= filter, ?page= and ?perPage= choose
// the rows; + Add and the pencils open the form.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { STAFF_PATH } from "@/features/staff/entities";
import { deleteStaff } from "@/features/staff/staff/actions";
import { StaffList } from "@/features/staff/staff/components/staff-list";
import { listStaff, staffFilterOptions } from "@/features/staff/staff/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage({
  searchParams,
}: PageProps<"/admin/staff">) {
  await requireRole("admin");
  const [list, filters] = await Promise.all([
    listStaff(await searchParams),
    staffFilterOptions(),
  ]);
  return (
    <>
      <PageHeader
        title="Staff"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Staff" },
        ]}
        actions={
          <ButtonLink
            href={STAFF_PATH.newStaff}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <StaffList list={list} filters={filters} remove={deleteStaff} />
    </>
  );
}
