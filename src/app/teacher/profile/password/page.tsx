// T-16 Update Password: PRD §3.5, §4.4 (no teacher design; same as A-52,
// docs/reference/screenshots/Admin Password Update.png).
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Update Password" };

export default async function TeacherPasswordPage() {
  const { user } = await requireRole("teacher");
  return <ProfileScreen userId={user.id} role="teacher" tab="password" />;
}
