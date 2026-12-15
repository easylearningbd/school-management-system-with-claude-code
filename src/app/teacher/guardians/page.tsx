// T-17 Parent List (read-only): PRD §4.3 Guardian, Teacher Dashboard/
// Guardian List.png. The admin's list without + Add Guardian, checkboxes or
// Action. Teachers see every guardian until OQ-2 scopes them
// (teacherGuardianScope in permissions.ts).
import { Download } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { TEACHER_STUDENTS_PATH } from "@/features/students/entities";
import { GuardianList } from "@/features/students/guardians/components/guardian-list";
import { listGuardians } from "@/features/students/guardians/queries";
import { requireRole, teacherGuardianScope } from "@/lib/permissions";

export const metadata: Metadata = { title: "Parent List" };

export default async function TeacherGuardiansPage({
  searchParams,
}: PageProps<"/teacher/guardians">) {
  await requireRole("teacher");
  const list = await listGuardians(
    TEACHER_STUDENTS_PATH.guardians,
    await searchParams,
    teacherGuardianScope(),
  );
  return (
    <>
      <PageHeader
        title="Parent List"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.teacher },
          { label: "Parent List" },
        ]}
        actions={
          <Button
            variant="outline"
            size="lg"
            unavailable
            icon={<Icon icon={Download} size={16} />}
          >
            Export
          </Button>
        }
      />
      <GuardianList list={list} />
    </>
  );
}
