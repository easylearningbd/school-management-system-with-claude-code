// A-48 Create Staff: PRD §4.3 Staff Manage ▸, Admin Dashboard/Staff Add 2.png.
// A teacher's login and staff record in one save (BR-P5, OQ-23).
import type { Metadata } from "next";
import { createStaff } from "@/features/staff/staff/actions";
import { StaffForm } from "@/features/staff/staff/components/staff-form";
import { staffFormOptions } from "@/features/staff/staff/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Create Staff" };

export default async function NewStaffPage() {
  await requireRole("admin");
  const options = await staffFormOptions();
  return <StaffForm staff={null} options={options} save={createStaff} />;
}
