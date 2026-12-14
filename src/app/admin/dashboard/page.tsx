// A-01 Dashboard: PRD §4.3, docs/design/screens/admin-dashboard.html and
// admin-dashboard-mobile.html.
import type { Metadata } from "next";
import { AdminDashboard } from "@/features/dashboard/components/admin-dashboard";
import { requireRole } from "@/lib/permissions";
import { getSessionBar } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  await requireRole("admin");
  const session = await getSessionBar();
  return <AdminDashboard today={new Date()} session={session} />;
}
