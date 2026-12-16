// A-49 Department: PRD §4 Staff, Admin Dashboard/Staff Department 2.png.
// Two panels, as A-13 Class Room, without row checkboxes or bulk delete.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  createDepartment,
  deleteDepartment,
  updateDepartment,
} from "@/features/staff/departments/actions";
import { DepartmentManager } from "@/features/staff/departments/components/department-manager";
import {
  listDepartments,
  managerChoices,
} from "@/features/staff/departments/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Department" };

export default async function DepartmentsPage({
  searchParams,
}: PageProps<"/admin/staff/departments">) {
  await requireRole("admin");
  const [list, managers] = await Promise.all([
    listDepartments(await searchParams),
    managerChoices(),
  ]);
  return (
    <>
      <PageHeader
        title="Department"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Department" },
        ]}
      />
      <DepartmentManager
        list={list}
        managers={managers}
        actions={{
          create: createDepartment,
          update: updateDepartment,
          remove: deleteDepartment,
        }}
      />
    </>
  );
}
