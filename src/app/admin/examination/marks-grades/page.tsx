// A-19 Marks Grade list: PRD §4, Admin Dashboard/Marks Grade 2.png.
// Highest band first; ?q= searches the names, ?page= and ?perPage= choose
// the rows. A yellow note says which percents no active grade covers
// (BR-E1); + Add Marks Grade and the pencils open the form pages.
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { EXAMINATION_PATH } from "@/features/examination/entities";
import { deleteMarksGrade } from "@/features/examination/marks-grades/actions";
import { MarksGradeList } from "@/features/examination/marks-grades/components/marks-grade-list";
import {
  listActiveBands,
  listMarksGrades,
} from "@/features/examination/marks-grades/queries";
import {
  coverageGaps,
  coverageMessage,
} from "@/features/examination/marks-grades/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Marks Grade" };

export default async function MarksGradesPage({
  searchParams,
}: PageProps<"/admin/examination/marks-grades">) {
  await requireRole("admin");
  const [list, bands] = await Promise.all([
    listMarksGrades(await searchParams),
    listActiveBands(),
  ]);
  const gaps = coverageGaps(bands);
  return (
    <>
      <PageHeader
        title="Marks Grade"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Marks Grade" },
        ]}
        actions={
          <ButtonLink
            href={`${EXAMINATION_PATH.marksGrades}/new`}
            size="lg"
            icon={<Icon icon={Plus} size={16} />}
          >
            Add Marks Grade
          </ButtonLink>
        }
      />
      {gaps.length > 0 ? (
        <Alert tone="warning" title={coverageMessage(gaps)} />
      ) : null}
      <MarksGradeList list={list} remove={deleteMarksGrade} />
    </>
  );
}
