// Admin area: every page under /admin except /admin/login, which lives in the
// (auth) route group and so is outside this layout.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireRole } from "@/lib/permissions";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requireRole("admin");
  return (
    <DashboardShell
      role="admin"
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
