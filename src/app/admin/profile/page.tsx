// A-51 My Profile: PRD §4.3, docs/reference/screenshots/Admin Profile.png.
// ?edit=1 opens the Edit form (not designed; PRD §4.3).
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "My Profile" };

export default async function AdminProfilePage({
  searchParams,
}: PageProps<"/admin/profile">) {
  const { user } = await requireRole("admin");
  const { edit } = await searchParams;
  return (
    <ProfileScreen
      userId={user.id}
      role="admin"
      tab="profile"
      edit={edit === "1"}
    />
  );
}
