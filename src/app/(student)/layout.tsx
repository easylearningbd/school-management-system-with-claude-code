// Student area: /dashboard and the pages under it. A route group, because the
// student pages have no common URL prefix of their own.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireAreaRole } from "@/lib/permissions";

export default async function StudentLayout({ children }: LayoutProps<"/">) {
  // The pages send a student who must change the default password to Update
  // Password; a layout must not (see requireAreaRole).
  const { user } = await requireAreaRole("student");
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
