// A-54 Parent Edit (no design of its own): the create form at /[id]/edit,
// filled in, with the saved photos. An id that is not a guardian shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateGuardian } from "@/features/students/guardians/actions";
import { GuardianForm } from "@/features/students/guardians/components/guardian-form";
import { getGuardian } from "@/features/students/guardians/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";

export const metadata: Metadata = { title: "Parent Edit" };

export default async function EditGuardianPage({
  params,
}: PageProps<"/admin/guardians/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const guardian = await getGuardian(id);
  if (!guardian) notFound();
  return (
    <GuardianForm
      guardian={guardian}
      save={updateGuardian.bind(null, guardian.id)}
    />
  );
}
