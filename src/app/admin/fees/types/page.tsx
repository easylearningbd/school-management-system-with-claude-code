// A-44 Fees Type: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees Type 2.png.
// Two panels, as A-40 Leave Type, with an optional Code.
// ?page= and ?perPage= choose the rows; editing happens in the left form.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import {
  createFeesType,
  deleteFeesType,
  updateFeesType,
} from "@/features/fees/types/actions";
import { FeesTypeManager } from "@/features/fees/types/components/fees-type-manager";
import { listFeesTypes } from "@/features/fees/types/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Fees Type" };

export default async function FeesTypesPage({
  searchParams,
}: PageProps<"/admin/fees/types">) {
  await requireRole("admin");
  const list = await listFeesTypes(await searchParams);
  return (
    <>
      <PageHeader
        title="Fees Type"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Type" },
        ]}
      />
      <FeesTypeManager
        list={list}
        actions={{
          create: createFeesType,
          update: updateFeesType,
          remove: deleteFeesType,
        }}
      />
    </>
  );
}
