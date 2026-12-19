// A-35 Online Admission (Applications): PRD §4.3 Students ▸ Online
// admission, online-admission-applications.html in our design system. Every
// session's applications, newest first, with Class, Status and keyword
// filters. Admin only.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import {
  changeOnlineAdmissionStatus,
  deleteOnlineAdmission,
} from "@/features/admission/applications/actions";
import { ApplicationList } from "@/features/admission/applications/components/application-list";
import {
  applicationClassChoices,
  listApplications,
} from "@/features/admission/applications/queries";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Online Admission" };

export default async function OnlineAdmissionPage({
  searchParams,
}: PageProps<"/admin/online-admission">) {
  await requireRole("admin");
  const [list, classes] = await Promise.all([
    listApplications(await searchParams),
    applicationClassChoices(),
  ]);
  return (
    <>
      <PageHeader
        title="Online Admission"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Online Admission" },
        ]}
      />
      <ApplicationList
        list={list}
        classes={classes}
        change={changeOnlineAdmissionStatus}
        remove={deleteOnlineAdmission}
      />
    </>
  );
}
