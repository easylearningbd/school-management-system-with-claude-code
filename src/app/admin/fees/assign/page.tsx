// A-56 Fees Assign list: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Assign 2.png, with the Students List modal (Fees Assign Students 2.png).
// The working session's fees assigns, newest first; ?q= searches the group
// and class names.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { deleteFeesAssign } from "@/features/fees/assign/actions";
import { FeesAssignList } from "@/features/fees/assign/components/fees-assign-list";
import { listFeesAssigns } from "@/features/fees/assign/queries";
import { FEES_PATH } from "@/features/fees/entities";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fees Assign" };

export default async function FeesAssignPage({
  searchParams,
}: PageProps<"/admin/fees/assign">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const list = await listFeesAssigns(session?.id ?? null, await searchParams);
  return (
    <>
      <PageHeader
        title="Fees Assign"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Assign" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="lg" unavailable icon={<Icon icon={Plus} size={16} />}>
              Import Fees
            </Button>
            <ButtonLink
              href={FEES_PATH.newAssign}
              size="lg"
              icon={<Icon icon={Plus} size={16} />}
            >
              Add
            </ButtonLink>
          </div>
        }
      />
      <FeesAssignList list={list} remove={deleteFeesAssign} />
    </>
  );
}
