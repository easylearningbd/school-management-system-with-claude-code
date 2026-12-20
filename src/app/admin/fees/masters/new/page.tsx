// A-46 Fees Master add: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Master add.png (Fees Master Add 2.png). Saved in the working session.
import type { Metadata } from "next";
import { createFeesMaster } from "@/features/fees/masters/actions";
import { FeesMasterForm } from "@/features/fees/masters/components/fees-master-form";
import { getFeesMasterFormOptions } from "@/features/fees/masters/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Add Fees Master" };

export default async function NewFeesMasterPage() {
  await requireRole("admin");
  const options = await getFeesMasterFormOptions(null);
  return (
    <FeesMasterForm master={null} options={options} save={createFeesMaster} />
  );
}
