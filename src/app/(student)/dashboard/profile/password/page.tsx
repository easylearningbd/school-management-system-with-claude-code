// S-11 Update Password: PRD §3.5, §4.5 (no student design; same as A-52,
// docs/reference/screenshots/Admin Password Update.png).
import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/components/profile-screen";
import { mustChangePassword, requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Update Password" };

export default async function StudentPasswordPage() {
  const { user } = await requireRole("student");
  return (
    <ProfileScreen
      userId={user.id}
      role="student"
      tab="password"
      mustChangePassword={await mustChangePassword(user.id, "student")}
    />
  );
}
