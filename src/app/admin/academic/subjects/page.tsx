// A-07 Subject list: PRD §4.3, docs/reference/screenshots/Subject.png.
// ?page= and ?perPage= choose the rows; + Add and the pencils open the form.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ACADEMIC_PATH } from "@/features/academic/entities";
import { deleteSubject } from "@/features/academic/subjects/actions";
import { SubjectList } from "@/features/academic/subjects/components/subject-list";
import { listSubjects } from "@/features/academic/subjects/queries";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Subject" };

export default async function SubjectsPage({
  searchParams,
}: PageProps<"/admin/academic/subjects">) {
  await requireRole("admin");
  const list = await listSubjects(await searchParams);
  return (
    <>
      <PageHeader
        title="Subject"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Subject" },
        ]}
        actions={
          <ButtonLink
            href={`${ACADEMIC_PATH.subjects}/new`}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add
          </ButtonLink>
        }
      />
      <SubjectList list={list} remove={deleteSubject} />
    </>
  );
}
