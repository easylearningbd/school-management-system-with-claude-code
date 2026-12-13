// Teacher area: every page under /teacher.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireRole } from "@/lib/permissions";

export default async function TeacherLayout({
  children,
}: LayoutProps<"/teacher">) {
  const { user } = await requireRole("teacher");
  return (
    <DashboardShell
      role="teacher"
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
