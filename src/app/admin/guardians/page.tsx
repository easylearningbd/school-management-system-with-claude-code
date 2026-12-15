// A-53 Parent List: PRD §4.3 Guardian, Admin Dashboard/Guardian List.png.
// ?q= searches, ?page= and ?perPage= choose the rows; + Add Guardian and the
// pencils open the form.
import { Download, Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { STUDENTS_PATH } from "@/features/students/entities";
import { deleteGuardian } from "@/features/students/guardians/actions";
import { GuardianList } from "@/features/students/guardians/components/guardian-list";
import { listGuardians } from "@/features/students/guardians/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Parent List" };

export default async function GuardiansPage({
  searchParams,
}: PageProps<"/admin/guardians">) {
  await requireRole("admin");
  const list = await listGuardians(STUDENTS_PATH.guardians, await searchParams);
  return (
    <>
      <PageHeader
        title="Parent List"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Parent List" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="lg"
              unavailable
              icon={<Icon icon={Download} size={16} />}
            >
              Export
            </Button>
            <ButtonLink
              href={`${STUDENTS_PATH.guardians}/new`}
              size="lg"
              icon={<Icon icon={Plus} size={16} />}
            >
              Add Guardian
            </ButtonLink>
          </div>
        }
      />
      <GuardianList list={list} remove={deleteGuardian} />
    </>
  );
}
