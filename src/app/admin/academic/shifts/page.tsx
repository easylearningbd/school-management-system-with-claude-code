// A-04 Shift: PRD §4.3, docs/reference/screenshots/Shift.png.
// Same as A-02 Class without row checkboxes or bulk delete (as designed).
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import {
  createShift,
  deleteShift,
  updateShift,
} from "@/features/academic/actions";
import { SHIFT_NOUNS } from "@/features/academic/entities";
import { listShifts } from "@/features/academic/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Shift" };

export default async function ShiftsPage({
  searchParams,
}: PageProps<"/admin/academic/shifts">) {
  await requireRole("admin");
  const list = await listShifts(await searchParams);
  return (
    <NameStatusPage
      nouns={SHIFT_NOUNS}
      list={list}
      actions={{
        create: createShift,
        update: updateShift,
        remove: deleteShift,
      }}
    />
  );
}
