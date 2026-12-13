// Student area: /dashboard and the pages under it. A route group, because the
// student pages have no common URL prefix of their own.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireRole } from "@/lib/permissions";

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireRole("student");
  return (
    <DashboardShell
      role="student"
      user={{
        name: user.name,
        email: user.email,
        initials: initialsOf(user.name),
      }}
    >
      {children}
    </DashboardShell>
  );
}
