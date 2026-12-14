// S-01 Dashboard: PRD §4.5, docs/design/screens/student-dashboard.html and
// student-dashboard-mobile.html.
import type { Metadata } from "next";
import { StudentDashboard } from "@/features/dashboard/components/student-dashboard";
import { requireRole } from "@/lib/permissions";
import { getWorkingSession } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function StudentDashboardPage() {
  const { user } = await requireRole("student");
  const session = await getWorkingSession();
  return (
    <StudentDashboard
      name={user.name}
      today={new Date()}
      sessionYear={session?.name ?? "—"}
    />
  );
}
