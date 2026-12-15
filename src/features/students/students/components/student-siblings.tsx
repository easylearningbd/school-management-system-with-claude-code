import { UsersRound } from "lucide-react";
import { StatCard } from "@/components/shared/stat-card";
import { InitialsAvatar } from "@/components/ui/avatar";
import { initialsOf } from "@/lib/format";
import type { Sibling } from "../schemas";

// Siblings under Select Guardian (Student Edit.png): how many students the
// chosen guardian already has, then a card for each. The design's Siblings
// Discount card is left out: there are no fees yet.

const NA = "N/A";

type StudentSiblingsProps = {
  siblings: readonly Sibling[];
  loading: boolean;
  error: string | null;
};

export function StudentSiblings({
  siblings,
  loading,
  error,
}: StudentSiblingsProps) {
  return (
    <section
      aria-labelledby="siblings-title"
      aria-busy={loading || undefined}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-0.5">
        <h3 id="siblings-title" className="text-lg font-semibold text-heading">
          Siblings
        </h3>
        <p className="text-sm text-muted-foreground">
          Students already linked to this guardian
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard
              label="Siblings"
              value={loading ? "…" : String(siblings.length)}
              footer="Existing students linked to this guardian"
              icon={UsersRound}
            />
          </div>
          {siblings.length > 0 ? (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {siblings.map((sibling) => (
                <li key={sibling.id}>
                  <SiblingCard sibling={sibling} />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}

function SiblingCard({ sibling }: { sibling: Sibling }) {
  return (
    <article className="flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <header className="flex items-center gap-3">
        <InitialsAvatar initials={initialsOf(sibling.name)} size="lg" />
        <div className="flex min-w-0 flex-col">
          <h4 className="truncate font-semibold text-heading">
            {sibling.name}
          </h4>
          <p className="text-sm text-muted-foreground">
            Admission No: {sibling.admissionNo}
          </p>
        </div>
      </header>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Item label="Roll No" value={sibling.rollNo?.toString() ?? NA} />
        <Item label="Class" value={sibling.className ?? NA} />
        <Item label="Date Of Birth" value={sibling.dateOfBirth} />
        <Item label="Admission Date" value={sibling.admissionDate} />
        <Item label="Email" value={sibling.email ?? NA} wide />
        <Item label="Mobile" value={sibling.mobile ?? NA} wide />
      </dl>
    </article>
  );
}

function Item({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-heading">{value}</dd>
    </div>
  );
}
