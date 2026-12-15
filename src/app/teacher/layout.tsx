// Teacher area: every page under /teacher.
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { initialsOf } from "@/lib/format";
import { requireAreaRole } from "@/lib/permissions";
import { getSessionBar } from "@/lib/session";

export default async function TeacherLayout({
  children,
}: LayoutProps<"/teacher">) {
  const { user } = await requireAreaRole("teacher");
  const session = await getSessionBar();
  return (
    <DashboardShell
      role="teacher"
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
