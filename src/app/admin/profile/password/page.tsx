// A-52 Update Password: PRD §3.5, §4.3,
// docs/reference/screenshots/Admin Password Update.png.
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Update Password" };

export default async function AdminPasswordPage() {
  const { user } = await requireRole("admin");
  return <ProfileScreen userId={user.id} role="admin" tab="password" />;
}
