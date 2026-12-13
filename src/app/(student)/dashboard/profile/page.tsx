// S-11 My Profile: PRD §4.5 (no student design; same as A-51,
// docs/reference/screenshots/Admin Profile.png). Inside the student area
// (/dashboard/*). ?edit=1 opens the Edit form.
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "My Profile" };

export default async function StudentProfilePage({
  searchParams,
}: PageProps<"/dashboard/profile">) {
  const { user } = await requireRole("student");
  const { edit } = await searchParams;
  return (
    <ProfileScreen
      userId={user.id}
      role="student"
      tab="profile"
      edit={edit === "1"}
    />
  );
}
