// A-45 Fees Master list: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Master.png (Fees Master 2.png). The working session's fees masters,
// newest first; ?q= searches the group and type names.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { FEES_PATH } from "@/features/fees/entities";
import { deleteFeesMaster } from "@/features/fees/masters/actions";
import { FeesMasterList } from "@/features/fees/masters/components/fees-master-list";
import { listFeesMasters } from "@/features/fees/masters/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fees Master" };

export default async function FeesMastersPage({
  searchParams,
}: PageProps<"/admin/fees/masters">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const list = await listFeesMasters(session?.id ?? null, await searchParams);
  return (
    <>
      <PageHeader
        title="Fees Master"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Master" },
        ]}
        actions={
          <ButtonLink
            href={FEES_PATH.newMaster}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <FeesMasterList list={list} remove={deleteFeesMaster} />
    </>
  );
}
