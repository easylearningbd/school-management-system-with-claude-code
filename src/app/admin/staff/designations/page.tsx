// A-50 Designation: PRD §4 Staff, Admin Dashboard/Staff Designation 2.png.
// The shared name + status page, with an "SL" column and no row checkboxes
// or bulk delete. ?page= and ?perPage= choose the rows; editing happens in
// the left form.
import type { Metadata } from "next";
import { NameStatusPage } from "@/components/shared/name-status-page";
import {
  createDesignation,
  deleteDesignation,
  updateDesignation,
} from "@/features/staff/designations/actions";
import { listDesignations } from "@/features/staff/designations/queries";
import { DESIGNATION_NOUNS } from "@/features/staff/entities";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Designation" };

export default async function DesignationsPage({
  searchParams,
}: PageProps<"/admin/staff/designations">) {
  await requireRole("admin");
  const list = await listDesignations(await searchParams);
  return (
    <NameStatusPage
      nouns={DESIGNATION_NOUNS}
      serialLabel="SL"
      nameWidth="w-[58%]"
      list={list}
      actions={{
        create: createDesignation,
        update: updateDesignation,
        remove: deleteDesignation,
      }}
    />
  );
}
