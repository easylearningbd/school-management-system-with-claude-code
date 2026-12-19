import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import { PhotoAvatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { admissionFileUrl } from "../../entities";
import type { ApplicationPerson, ApplicationRecord } from "../schemas";
import { AdmissionStatusBadge } from "./admission-status-badge";

// A-35 View (no design of its own; the form's fields in its order, in the
// cards of the admin's details pages): Application, Student, Academic,
// Previous school, Document, then Guardian, Father and Mother with their
// photos. An empty optional field shows "—".

const NONE = "—";

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium wrap-anywhere text-heading">
        {children}
      </dd>
    </div>
  );
}

function Items({
  items,
}: {
  items: { label: string; value: string | null }[];
}) {
  return (
    <>
      {items.map((item) => (
        <Item key={item.label} label={item.label}>
          {item.value === null || item.value === "" ? NONE : item.value}
        </Item>
      ))}
    </>
  );
}

function DetailCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="p-6">{children}</div>
    </Card>
  );
}

/** A person's card: the photo (or the grey default) beside the details. */
function PersonCard({
  title,
  person,
  photoLabel,
}: {
  title: string;
  person: ApplicationPerson;
  photoLabel: string;
}) {
  return (
    <DetailCard title={title}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        {person.photoFileId === null ? (
          <PhotoAvatar src={null} size="xl" />
        ) : (
          <a
            href={admissionFileUrl(person.photoFileId)}
            target="_blank"
            rel="noopener"
            aria-label={`Open the ${photoLabel}`}
            className="flex-none self-start rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <PhotoAvatar src={admissionFileUrl(person.photoFileId)} size="xl" />
          </a>
        )}
        <dl className="grid min-w-0 flex-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          <Items items={person.items} />
        </dl>
      </div>
    </DetailCard>
  );
}

export function ApplicationView({
  application: a,
}: {
  application: ApplicationRecord;
}) {
  return (
    <div className="flex flex-col gap-6">
      <DetailCard title="Application">
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Item label="Application No">
            <span className="tabular-nums">{a.applicationNo}</span>
          </Item>
          <Item label="Submitted">{a.submittedAt}</Item>
          <Item label="Status">
            <AdmissionStatusBadge status={a.status} />
          </Item>
          <Item label="Reviewed By">
            {a.reviewedBy === null
              ? NONE
              : `${a.reviewedBy}${a.reviewedAt ? `, ${a.reviewedAt}` : ""}`}
          </Item>
        </dl>
      </DetailCard>

      <PersonCard
        title="Student"
        person={a.student}
        photoLabel="student's photo"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DetailCard title="Academic">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Items items={a.academic} />
          </dl>
        </DetailCard>
        <DetailCard title="Previous School">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Item label="Attend School Previously">
              {a.previousSchool.attended ? "Yes" : "No"}
            </Item>
            <Item label="Previous School Name">
              {a.previousSchool.name ?? NONE}
            </Item>
          </dl>
        </DetailCard>
      </div>

      <DetailCard title="Document">
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <Item label="Document Name">{a.document.name ?? NONE}</Item>
          <Item label="Document">
            {a.document.fileId === null ? (
              NONE
            ) : (
              <a
                href={admissionFileUrl(a.document.fileId)}
                aria-label={`Download the document of ${a.studentName}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon icon={Download} size={16} />
                Download
              </a>
            )}
          </Item>
        </dl>
      </DetailCard>

      <PersonCard
        title="Guardian"
        person={a.guardian}
        photoLabel="guardian's photo"
      />
      <PersonCard
        title="Father"
        person={a.father}
        photoLabel="father's photo"
      />
      <PersonCard
        title="Mother"
        person={a.mother}
        photoLabel="mother's photo"
      />
    </div>
  );
}
