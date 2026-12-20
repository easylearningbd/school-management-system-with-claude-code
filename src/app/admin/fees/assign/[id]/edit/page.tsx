// A-57 Fees Assign edit: the add form, filled in (Fees Assign Add 2.png),
// with the group, class and section fixed. An id that is not an assign of
// the working session shows 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveFeesAssign } from "@/features/fees/assign/actions";
import { FeesAssignForm } from "@/features/fees/assign/components/fees-assign-form";
import {
  assignStudents,
  getFeesAssignForEdit,
  getFeesAssignFormOptions,
} from "@/features/fees/assign/queries";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Edit Fees Assign" };

export default async function EditFeesAssignPage({
  params,
}: PageProps<"/admin/fees/assign/[id]/edit">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  if (id === null) notFound();
  const session = await getWorkingSession();
  const assign = await getFeesAssignForEdit(id, session?.id ?? null);
  if (!session || !assign) notFound();
  const [options, students] = await Promise.all([
    getFeesAssignFormOptions(session, assign),
    assignStudents(prisma, {
      sessionId: session.id,
      classId: assign.classId,
      sectionId: assign.sectionId,
      assignId: assign.id,
    }),
  ]);
  return (
    <FeesAssignForm
      // A new form when the assign changes under the same page.
      key={assign.id}
      assign={assign}
      options={options}
      initialStudents={students}
      save={saveFeesAssign.bind(null, assign.id)}
    />
  );
}
