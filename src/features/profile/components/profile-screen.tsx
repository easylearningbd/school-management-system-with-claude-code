import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { DASHBOARD_PATH, type Role } from "@/features/auth/rules";
import { hasStaffRecord } from "@/lib/account-status";
import { fromIsoDate, toIsoDate, todayAtSchool } from "@/lib/format";
import { PROFILE_MESSAGES } from "../messages";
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
  /**
   * A student who must replace the default password: Update Password says
   * so, and a successful change opens the dashboard.
   */
  mustChangePassword?: boolean;
};

export async function ProfileScreen({
  userId,
  role,
  tab,
  edit = false,
  mustChangePassword = false,
}: ProfileScreenProps) {
  const [profile, managed] = await Promise.all([
    getProfile(userId),
    // A teacher with a staff record: the school office keeps their name,
    // phone and date of birth (A-48), so there is nothing to edit here.
    hasStaffRecord(userId, role),
  ]);
  const editing = tab === "profile" && edit && !managed;

  return (
    <>
      <PageHeader
        title="My Profile"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH[role] },
          { label: "My Profile" },
        ]}
      />
      <ProfileHeaderCard
        role={role}
        profile={profile}
        showEdit={!editing && !managed}
      >
        <ProfileTabs role={role} active={tab} />
        {tab === "password" ? (
          <>
            {mustChangePassword ? (
              <Alert tone="info" title={PROFILE_MESSAGES.setNewPassword} />
            ) : null}
            <ChangePasswordForm
              doneHref={mustChangePassword ? DASHBOARD_PATH[role] : undefined}
            />
          </>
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
          <ProfileDetails
            profile={profile}
            note={managed ? PROFILE_MESSAGES.managedByOffice : undefined}
          />
        )}
      </ProfileHeaderCard>
    </>
  );
}
