import { FeesOverview } from "@/features/fees/student-fees/components/fees-overview";
import { StudentFeesTable } from "@/features/fees/student-fees/components/student-fees-table";
import { studentFees } from "@/features/fees/student-fees/queries";
import type { DetailsTabProps } from "./types";

// Fees tab (A-55, T-18; Student Details Fees 2.png): the student's fees in
// the working session, totalled in the Fees Overview, then listed by due
// date (BR-F2): an unpaid fee with today's fine, a paid one with what its
// payment saved (the fine of its payment date). Read-only for admins and
// teachers alike: fees are assigned in Fees Assign and paid in Fees
// Collect.
export async function FeesTab({ studentId, sessionId, page }: DetailsTabProps) {
  const fees = await studentFees(studentId, sessionId, page);
  return (
    <div className="flex flex-col gap-6">
      <FeesOverview totals={fees.totals} />
      <StudentFeesTable page={fees.page} />
    </div>
  );
}
