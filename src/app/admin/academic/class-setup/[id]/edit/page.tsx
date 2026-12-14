// A-06 Class Setup edit (no design): the add form at /[id]/edit, filled in.
// An id that is not a setup shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateClassSetup } from "@/features/academic/class-setup/actions";
import { ClassSetupForm } from "@/features/academic/class-setup/components/class-setup-form";
import {
  classSetupOptions,
  getClassSetup,
} from "@/features/academic/class-setup/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";

export const metadata: Metadata = { title: "Edit Class Setup" };

export default async function EditClassSetupPage({
  params,
}: PageProps<"/admin/academic/class-setup/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const setup = await getClassSetup(id);
  if (!setup) notFound();
  const options = await classSetupOptions(setup);
  return (
    <ClassSetupForm
      options={options}
      setup={setup}
      save={updateClassSetup.bind(null, setup.id)}
    />
  );
}
