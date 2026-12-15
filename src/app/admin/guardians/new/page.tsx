// A-54 Parent Create: PRD §4.3 Guardian, Admin Dashboard/Guardian Create.png.
import type { Metadata } from "next";
import { createGuardian } from "@/features/students/guardians/actions";
import { GuardianForm } from "@/features/students/guardians/components/guardian-form";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Parent Create" };

export default async function NewGuardianPage() {
  await requireRole("admin");
  return <GuardianForm guardian={null} save={createGuardian} />;
}
