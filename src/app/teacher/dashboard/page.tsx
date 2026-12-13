// T-01 Dashboard: PRD §4.4, docs/design/screens/teacher-dashboard.html and
// teacher-dashboard-mobile.html.
import type { Metadata } from "next";
import { TeacherDashboard } from "@/features/dashboard/components/teacher-dashboard";
import { requireRole } from "@/lib/permissions";

export const metadata: Metadata = { title: "Dashboard" };

export default async function TeacherDashboardPage() {
  const { user } = await requireRole("teacher");
  return <TeacherDashboard name={user.name} today={new Date()} />;
}
