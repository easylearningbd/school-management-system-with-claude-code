// A-48 Edit Staff: PRD §4.3 Staff Manage ▸, Admin Dashboard/Staff Add 2.png
// filled in. Keyed by the teacher's user id, so a teacher made by the seed
// (no staff row yet) can be edited too: saving creates the row. The saved
// designation and department stay offered even when inactive. An id that
// isn't a teacher's (unknown, an admin, a student, malformed) shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateStaff } from "@/features/staff/staff/actions";
import { StaffForm } from "@/features/staff/staff/components/staff-form";
import {
  getStaffForEdit,
  staffFormOptions,
} from "@/features/staff/staff/queries";
import { parseUserId } from "@/features/staff/staff/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Edit Staff" };

export default async function EditStaffPage({
  params,
}: PageProps<"/admin/staff/[userId]/edit">) {
  await requireRole("admin");
  const userId = parseUserId((await params).userId);
  if (userId === null) notFound();
  const staff = await getStaffForEdit(userId);
  if (!staff) notFound();
  const options = await staffFormOptions({
    designationId: staff.designationId,
    departmentId: staff.departmentId,
  });
  return (
    <StaffForm
      staff={staff}
      options={options}
      save={updateStaff.bind(null, staff.userId)}
    />
  );
}
