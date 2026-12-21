import { notFound } from "next/navigation";
import { PromotionHistory } from "@/features/students/promotion/components/promotion-history";
import { promotionHistory } from "@/features/students/promotion/queries";
import { GENDER_LABEL } from "@/features/students/students/rules";
import { getStudentProfile } from "@/features/students/students/queries";
import { DetailCard } from "./detail-card";
import { NA, type DetailsTabProps } from "./types";

// Profile tab (Student Details Profile.png): Personal Details under the
// name (with the Department after the Gender), Contact Details under the
// mobile, then the Promotion History (A-34; not in the design).
export async function ProfileTab({ studentId }: DetailsTabProps) {
  const [profile, history] = await Promise.all([
    getStudentProfile(studentId),
    promotionHistory(studentId),
  ]);
  // Deleted between the page's check and this read.
  if (!profile) notFound();
  return (
    <div className="flex flex-col gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DetailCard
          title="Personal Details"
          subtitle={profile.name}
          items={[
            { label: "Name", value: profile.name },
            { label: "Admission Number", value: profile.admissionNo },
            { label: "Date Of Birth", value: profile.dateOfBirth },
            {
              label: "Gender",
              value: profile.gender ? GENDER_LABEL[profile.gender] : null,
            },
            { label: "Department", value: profile.department },
          ]}
        />
        <DetailCard
          title="Contact Details"
          subtitle={profile.mobile ?? NA}
          items={[
            { label: "Mobile", value: profile.mobile },
            { label: "Email", value: profile.email },
            { label: "Nationality", value: profile.nationality },
            { label: "Place Of Birth", value: profile.placeOfBirth },
            { label: "Address", value: profile.address, wide: true },
          ]}
        />
      </div>
      <PromotionHistory rows={history} />
    </div>
  );
}
