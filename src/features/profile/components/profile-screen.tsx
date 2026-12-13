import { PageHeader } from "@/components/layout/page-header";
import { DASHBOARD_PATH, type Role } from "@/features/auth/rules";
import { fromIsoDate, toIsoDate, todayAtSchool } from "@/lib/format";
import { getProfile } from "../queries";
import { ChangePasswordForm } from "./change-password-form";
import { EditProfileForm } from "./edit-profile-form";
import { ProfileDetails } from "./profile-details";
import { ProfileHeaderCard } from "./profile-header-card";
import { ProfileTabs, type ProfileTab } from "./profile-tabs";

// My Profile and Update Password, the same for every role (A-51, A-52, T-16,
// S-11). Each role's page checks its role, then renders this with the id
// from its session.

const DAY_MS = 24 * 60 * 60 * 1000;

type ProfileScreenProps = {
  userId: string;
  role: Role;
  tab: ProfileTab;
  /** The My Profile tab with its Edit form open (?edit=1). */
  edit?: boolean;
};

export async function ProfileScreen({
  userId,
  role,
  tab,
  edit = false,
}: ProfileScreenProps) {
  const profile = await getProfile(userId);
  const editing = tab === "profile" && edit;

  return (
    <>
      <PageHeader
        title="My Profile"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "My Profile" },
        ]}
      />
      <ProfileHeaderCard role={role} profile={profile} showEdit={!editing}>
        <ProfileTabs role={role} active={tab} />
        {tab === "password" ? (
          <ChangePasswordForm />
        ) : editing ? (
          <EditProfileForm
            role={role}
            email={profile.email}
            defaultValues={{
              name: profile.name,
              phone: profile.phone ?? "",
              dateOfBirth: profile.dateOfBirth
                ? toIsoDate(profile.dateOfBirth)
                : "",
            }}
            maxDate={toIsoDate(
              new Date(fromIsoDate(todayAtSchool()).getTime() - DAY_MS),
            )}
          />
        ) : (
          <ProfileDetails profile={profile} />
        )}
      </ProfileHeaderCard>
    </>
  );
}
