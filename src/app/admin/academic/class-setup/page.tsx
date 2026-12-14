// A-05 Class Setup list: PRD §4.3, docs/reference/screenshots/Class Setup.png.
// ?page= and ?perPage= choose the rows; + Add and the pencils open the form.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { deleteClassSetup } from "@/features/academic/class-setup/actions";
import { ClassSetupList } from "@/features/academic/class-setup/components/class-setup-list";
import { listClassSetups } from "@/features/academic/class-setup/queries";
import { ACADEMIC_PATH } from "@/features/academic/entities";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Class Setup" };

export default async function ClassSetupPage({
  searchParams,
}: PageProps<"/admin/academic/class-setup">) {
  await requireRole("admin");
  const list = await listClassSetups(await searchParams);
  return (
    <>
      <PageHeader
        title="Class Setup"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Class Setup" },
        ]}
        actions={
          <ButtonLink
            href={`${ACADEMIC_PATH.classSetup}/new`}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <ClassSetupList list={list} remove={deleteClassSetup} />
    </>
  );
}
