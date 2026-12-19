// P-03 Online Admission: PRD §4.2 (onlineadmission.png). Public: no login.
// The choices are read on every request (sessions, classes and shifts
// change), and passed to the form; there is no public API.
import type { Metadata } from "next";
import { connection } from "next/server";
import { PageBanner } from "@/components/layout/page-banner";
import { submitOnlineAdmission } from "@/features/admission/actions";
import { AdmissionForm } from "@/features/admission/components/admission-form";
import { getAdmissionChoices } from "@/features/admission/queries";
import { ADMISSION_MESSAGES as M } from "@/features/admission/rules";
import { SITE_CONTAINER } from "@/features/website/components/section";
import { SCHOOL_INFO } from "@/lib/school";

const TITLE = "Online Admission";

export const metadata: Metadata = {
  title: TITLE,
  description: `Apply online for admission to ${SCHOOL_INFO.name}.`,
};

export default async function OnlineAdmissionPage() {
  // Read at request time, never at build time.
  await connection();
  const choices = await getAdmissionChoices();
  return (
    <>
      <PageBanner title={TITLE} />
      <section aria-label="Admission form" className="py-16 md:py-22">
        <div className={SITE_CONTAINER}>
          <div className="mx-auto max-w-4xl rounded-xl border border-border bg-card p-6 shadow-card sm:p-10">
            <p className="mb-8 text-center text-lg font-medium text-primary">
              {M.intro}
            </p>
            {choices ? (
              <AdmissionForm choices={choices} submit={submitOnlineAdmission} />
            ) : (
              <p className="text-center text-foreground">{M.closed}</p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
