// A-06 Class Setup add: PRD §4.3, Class Setup Add 2.png (Section is a row of
// checkboxes; this answers the first half of OQ-17).
import type { Metadata } from "next";
import { createClassSetup } from "@/features/academic/class-setup/actions";
import { ClassSetupForm } from "@/features/academic/class-setup/components/class-setup-form";
import { classSetupOptions } from "@/features/academic/class-setup/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Setup" };

export default async function NewClassSetupPage() {
  await requireRole("admin");
  const options = await classSetupOptions(null);
  return (
    <ClassSetupForm options={options} setup={null} save={createClassSetup} />
  );
}
