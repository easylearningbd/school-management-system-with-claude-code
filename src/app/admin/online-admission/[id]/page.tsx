// A-35 Online Admission View: one application with its photos and
// document, Change status, Delete and Back. Admin only; an unknown id is a
// 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import {
  changeOnlineAdmissionStatus,
  deleteOnlineAdmission,
} from "@/features/admission/applications/actions";
import { ApplicationActions } from "@/features/admission/applications/components/application-actions";
import { ApplicationView } from "@/features/admission/applications/components/application-view";
import { getApplication } from "@/features/admission/applications/queries";
import { ADMISSION_PATH } from "@/features/admission/entities";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";
import { parseRecordId } from "@/lib/record";

export const metadata: Metadata = { title: "Online Admission" };

export default async function OnlineAdmissionViewPage({
  params,
}: PageProps<"/admin/online-admission/[id]">) {
  await requireRole("admin");
  const id = parseRecordId((await params).id);
  const application = id === null ? null : await getApplication(id);
  if (!application) notFound();
  return (
    <>
      <PageHeader
        title="Online Admission"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Online Admission", href: ADMISSION_PATH.list },
          { label: application.applicationNo },
        ]}
        actions={
          <ApplicationActions
            application={{
              id: application.id,
              studentName: application.studentName,
              applicationNo: application.applicationNo,
              status: application.status,
            }}
            change={changeOnlineAdmissionStatus}
            remove={deleteOnlineAdmission}
          />
        }
      />
      <ApplicationView application={application} />
    </>
  );
}
