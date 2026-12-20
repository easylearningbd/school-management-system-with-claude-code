// A-57 Fees Assign add: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Assign Add 2.png. Saved in the working session; a group, class and
// section that have an assign already open its Edit page instead.
import type { Metadata } from "next";
import { saveFeesAssign } from "@/features/fees/assign/actions";
import { FeesAssignForm } from "@/features/fees/assign/components/fees-assign-form";
import { getFeesAssignFormOptions } from "@/features/fees/assign/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Add Fees Assign" };

export default async function NewFeesAssignPage() {
  await requireRole("admin");
  const options = await getFeesAssignFormOptions(
    await getWorkingSession(),
    null,
  );
  return (
    <FeesAssignForm
      assign={null}
      options={options}
      initialStudents={null}
      save={saveFeesAssign.bind(null, null)}
    />
  );
}
