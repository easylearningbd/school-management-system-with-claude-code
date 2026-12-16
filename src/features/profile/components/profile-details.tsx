import { formatCalendarDate } from "@/lib/format";
import type { Profile } from "../queries";
import { EMPTY_VALUE } from "./profile-header-card";

type ProfileDetailsProps = {
  profile: Profile;
  /**
   * Said under the name, phone and date of birth when someone else keeps
   * them: "Managed by the school office" for a teacher with a staff record.
   */
  note?: string;
};

/** The My Profile tab: read-only, two columns (small grey label, bold value). */
export function ProfileDetails({ profile, note }: ProfileDetailsProps) {
  const rows = [
    { label: "Name", value: profile.name, managed: true },
    { label: "E Mail Address", value: profile.email, managed: false },
    { label: "Phone", value: profile.phone ?? EMPTY_VALUE, managed: true },
    {
      label: "Date Of Birth",
      value: profile.dateOfBirth
        ? formatCalendarDate(profile.dateOfBirth)
        : EMPTY_VALUE,
      managed: true,
    },
  ];

  return (
    <dl className="grid gap-x-7 gap-y-5 md:grid-cols-2">
      {rows.map((row) => (
        <div key={row.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-sm text-muted-foreground">{row.label}</dt>
          <dd className="text-base font-semibold break-words text-heading">
            {row.value}
          </dd>
          {note && row.managed ? (
            <dd className="text-xs text-muted-foreground">{note}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
