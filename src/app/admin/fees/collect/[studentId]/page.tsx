// Fees Collect details: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Collect Details 2.png and Fees Collect Pay 2.png. Admin only. One
// student's fees in the working session: tick unpaid fees and Collect them
// (paid in full, the fine of the payment date: BR-F2, OQ-12), or Revert a
// payment (marked, never deleted). An unknown student is a 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectDetails } from "@/features/fees/collect/components/collect-details";
import {
  collectFeesDetails,
  collectStudentCard,
} from "@/features/fees/collect/queries";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fees Collect" };

export default async function FeesCollectDetailsPage({
  params,
  searchParams,
}: PageProps<"/admin/fees/collect/[studentId]">) {
  await requireRole("admin");
  const studentId = parseRecordId((await params).studentId);
  if (studentId === null) notFound();
  const session = await getWorkingSession();
  const query = await searchParams;
  const [student, list] = await Promise.all([
    collectStudentCard(studentId, session?.id ?? null),
    collectFeesDetails(studentId, session?.id ?? null, query),
  ]);
  if (!student) notFound();
  return (
    <CollectDetails
      // A new page or search starts with nothing ticked.
      key={JSON.stringify([query.q, query.page, query.perPage])}
      student={student}
      list={list}
    />
  );
}
