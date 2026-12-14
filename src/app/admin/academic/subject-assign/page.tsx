// A-09 Subject Assign list: PRD §4.3, docs/reference/screenshots/Subject
// Assign 2.png (Subject Assign.png: the empty state). The working session's
// assigns only (BR-G4); ?page= and ?perPage= choose the rows.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ACADEMIC_PATH } from "@/features/academic/entities";
import { deleteSubjectAssign } from "@/features/academic/subject-assign/actions";
import { SubjectAssignList } from "@/features/academic/subject-assign/components/subject-assign-list";
import { listSubjectAssigns } from "@/features/academic/subject-assign/queries";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Subject Assign" };

export default async function SubjectAssignPage({
  searchParams,
}: PageProps<"/admin/academic/subject-assign">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const list = await listSubjectAssigns(
    await searchParams,
    session?.id ?? null,
  );
  return (
    <>
      <PageHeader
        title="Subject Assign"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Subject Assign" },
        ]}
        actions={
          <ButtonLink
            href={`${ACADEMIC_PATH.subjectAssign}/new`}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <SubjectAssignList list={list} remove={deleteSubjectAssign} />
    </>
  );
}
