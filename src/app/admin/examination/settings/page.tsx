// A-25 Examination Settings: PRD §4, Admin Dashboard/Examination Settings 2.png.
// One setting so far: the pass mark (BR-E4), 33 until an admin saves one.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { ExamSettingsForm } from "@/features/examination/settings/components/exam-settings-form";
import { getExamPassMark } from "@/features/examination/settings/queries";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Examination Settings" };

export default async function ExamSettingsPage() {
  await requireRole("admin");
  const passMark = await getExamPassMark();
  return (
    <>
      <PageHeader
        title="Examination Settings"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          // The Examination group has no page of its own.
          { label: "Examination" },
          { label: "Examination Settings" },
        ]}
      />
      <ExamSettingsForm passMark={String(passMark)} />
    </>
  );
}
