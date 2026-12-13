// T-16 My Profile: PRD §4.4 (no teacher design; same as A-51,
// docs/reference/screenshots/Admin Profile.png). ?edit=1 opens the Edit form.
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "My Profile" };

export default async function TeacherProfilePage({
  searchParams,
}: PageProps<"/teacher/profile">) {
  const { user } = await requireRole("teacher");
  const { edit } = await searchParams;
  return (
    <ProfileScreen
      userId={user.id}
      role="teacher"
      tab="profile"
      edit={edit === "1"}
    />
  );
}
