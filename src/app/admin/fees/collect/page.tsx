// Fees Collect search: PRD §4.3 Finance ▸ Fees, Admin Dashboard/Fees
// Collect 2.png. Admin only. The Filtering card (Class, Section, Select
// Student, Name) opens a search in the URL; the "Fees Collect" card lists
// the working session's students who have fees and match it, and Collect
// opens one student's fees. The design's "+ Add" is not built.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { CollectFilters } from "@/features/fees/collect/components/collect-filters";
import { CollectList } from "@/features/fees/collect/components/collect-list";
import {
  collectStudentChoices,
  listCollectStudents,
} from "@/features/fees/collect/queries";
import { parseCollectSearch } from "@/features/fees/collect/rules";
import { studentListClasses } from "@/features/students/students/queries";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Fees Collect" };

export default async function FeesCollectPage({
  searchParams,
}: PageProps<"/admin/fees/collect">) {
  await requireRole("admin");
  const session = await getWorkingSession();
  const params = await searchParams;
  const search = parseCollectSearch(params);
  const pair =
    session && search?.classId && search.sectionId
      ? { classId: search.classId, sectionId: search.sectionId }
      : null;
  const [classes, list, students] = await Promise.all([
    studentListClasses(),
    listCollectStudents(params, session?.id ?? null),
    pair && session
      ? collectStudentChoices(session.id, pair.classId, pair.sectionId)
      : [],
  ]);
  const values = {
    classId: search?.classId ? String(search.classId) : "",
    sectionId: search?.sectionId ? String(search.sectionId) : "",
    studentId: search?.studentId ? String(search.studentId) : "",
    name: search?.words.join(" ") ?? "",
  };
  return (
    <>
      <PageHeader
        title="Fees Collect"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Collect" },
        ]}
      />
      <Card>
        <CardHeader title="Filtering" />
        <CollectFilters
          key={JSON.stringify(values)}
          classes={classes}
          values={values}
          students={students}
        />
      </Card>
      <CollectList list={list} />
    </>
  );
}
