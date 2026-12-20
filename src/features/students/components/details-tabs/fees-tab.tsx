import { FeesOverview } from "@/features/fees/student-fees/components/fees-overview";
import { StudentFeesTable } from "@/features/fees/student-fees/components/student-fees-table";
import { studentFees } from "@/features/fees/student-fees/queries";
import type { DetailsTabProps } from "./types";

// Fees tab (A-55, T-18; Student Details Fees 2.png): the student's fees in
// the working session, totalled in the Fees Overview, then listed by due
// date with today's fine (BR-F2). Read-only for admins and teachers alike:
// fees are assigned in Fees Assign.
export async function FeesTab({ studentId, sessionId, page }: DetailsTabProps) {
  const fees = await studentFees(studentId, sessionId, page);
  return (
    <div className="flex flex-col gap-6">
      <FeesOverview totals={fees.totals} />
      <StudentFeesTable page={fees.page} />
    </div>
  );
}
