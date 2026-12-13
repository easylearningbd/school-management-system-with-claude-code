import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { InitialsAvatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { ROLE_LABEL, type Role } from "@/features/auth/rules";
import { initialsOf } from "@/lib/format";
import type { Profile } from "../queries";
import { editProfilePath } from "../rules";

// The profile card: docs/reference/screenshots/Admin Profile.png, in the
// app's colours (the screenshot's purple is the theme's primary). Banner,
// round initials avatar over its lower edge, name, "role · email · phone",
// and Edit; the tabs and their content go below.

const BANNER =
  "bg-[radial-gradient(circle_at_18%_40%,rgb(255_255_255/0.16),transparent_42%),linear-gradient(90deg,var(--color-sunrise-700),var(--color-sunrise-500)_55%,var(--color-sunrise-300))]";

export const EMPTY_VALUE = "—";

type ProfileHeaderCardProps = {
  role: Role;
  profile: Profile;
  /** Hidden while the Edit form is open. */
  showEdit: boolean;
  children: ReactNode;
};

export function ProfileHeaderCard({
  role,
  profile,
  showEdit,
  children,
}: ProfileHeaderCardProps) {
  return (
    <section
      aria-labelledby="profile-name"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card"
    >
      <div aria-hidden="true" className={`h-28 md:h-40 ${BANNER}`} />
      <div className="flex flex-col gap-6 px-4 pb-6 md:px-7 md:pb-7">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:gap-5">
          <InitialsAvatar
            initials={initialsOf(profile.name)}
            className="-mt-12 size-24 text-3xl font-normal shadow-lg ring-4 ring-card md:-mt-14 md:size-28 md:text-[2.75rem]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1 md:pb-2">
            <h2
              id="profile-name"
              className="text-2xl font-bold break-words"
              data-testid="profile-name"
            >
              {profile.name}
            </h2>
            <p
              className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"
              data-testid="profile-summary"
            >
              <span>{ROLE_LABEL[role]}</span>
              <span className="break-all">{profile.email}</span>
              <span>{profile.phone ?? EMPTY_VALUE}</span>
            </p>
          </div>
          {showEdit ? (
            <ButtonLink
              href={editProfilePath(role)}
              icon={
                <Pencil
                  className="size-4 flex-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              }
              className="self-start md:mb-2 md:self-end"
            >
              Edit
            </ButtonLink>
          ) : null}
        </div>
        {children}
      </div>
    </section>
  );
}
