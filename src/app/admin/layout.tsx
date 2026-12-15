// Admin area: every page under /admin except /admin/login, which lives in the
// (auth) route group and so is outside this layout.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireAreaRole } from "@/lib/permissions";
import { getSessionBar } from "@/lib/session";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requireAreaRole("admin");
  const session = await getSessionBar();
  return (
    <DashboardShell
      role="admin"
      session={session}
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
