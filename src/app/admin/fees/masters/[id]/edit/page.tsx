// A-46 Edit Fees Master: the add form, filled in (no design). An id that
// is not a fees master of the working session shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateFeesMaster } from "@/features/fees/masters/actions";
import { FeesMasterForm } from "@/features/fees/masters/components/fees-master-form";
import {
  getFeesMasterForEdit,
  getFeesMasterFormOptions,
} from "@/features/fees/masters/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Edit Fees Master" };

export default async function EditFeesMasterPage({
  params,
}: PageProps<"/admin/fees/masters/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const master = await getFeesMasterForEdit(id, session?.id ?? null);
  if (!master) notFound();
  const options = await getFeesMasterFormOptions(master);
  return (
    <FeesMasterForm
      master={master}
      options={options}
      save={updateFeesMaster.bind(null, master.id)}
    />
  );
}
