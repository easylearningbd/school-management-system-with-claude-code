import { formatCalendarDate } from "@/lib/format";
import type { Profile } from "../queries";
import { EMPTY_VALUE } from "./profile-header-card";

/** The My Profile tab: read-only, two columns (small grey label, bold value). */
export function ProfileDetails({ profile }: { profile: Profile }) {
  const rows = [
    { label: "Name", value: profile.name },
    { label: "E Mail Address", value: profile.email },
    { label: "Phone", value: profile.phone ?? EMPTY_VALUE },
    {
      label: "Date Of Birth",
      value: profile.dateOfBirth
        ? formatCalendarDate(profile.dateOfBirth)
        : EMPTY_VALUE,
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
        </div>
      ))}
    </dl>
  );
}
