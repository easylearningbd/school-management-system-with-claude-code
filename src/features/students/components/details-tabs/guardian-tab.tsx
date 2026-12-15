import { notFound } from "next/navigation";
import { getStudentGuardian } from "@/features/students/students/queries";
import { DetailCard } from "./detail-card";
import type { DetailsTabProps } from "./types";

// Guardian tab (Student Details Guardian.png): the father, the mother and
// the guardian from the student's guardian record (A-54). The record keeps
// no father or mother email, so those rows are left out.
export async function GuardianTab({ studentId }: DetailsTabProps) {
  const details = await getStudentGuardian(studentId);
  if (!details) notFound();
  const { father, mother, guardian } = details;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <DetailCard
        title="Father Details"
        columns={1}
        items={[
          { label: "Name", value: father.name },
          { label: "Phone", value: father.phone },
          { label: "Profession", value: father.profession },
          { label: "Nationality", value: father.nationality },
        ]}
      />
      <DetailCard
        title="Mother Details"
        columns={1}
        items={[
          { label: "Name", value: mother.name },
          { label: "Phone", value: mother.phone },
          { label: "Profession", value: mother.profession },
        ]}
      />
      <DetailCard
        title="Guardian Details"
        columns={1}
        items={[
          { label: "Name", value: guardian.name },
          { label: "Phone", value: guardian.phone },
          { label: "Email", value: guardian.email },
          { label: "Relation", value: guardian.relation },
          { label: "Profession", value: guardian.profession },
        ]}
      />
    </div>
  );
}
