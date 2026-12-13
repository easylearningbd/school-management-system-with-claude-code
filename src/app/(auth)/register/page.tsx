// P-06 Student register (new in Phase 1): built from the student sign-in
// design, docs/design/screens/student-sign-in.html. Always creates a student.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLinkLine } from "@/features/auth/components/auth-link-line";
import { RegisterForm } from "@/features/auth/components/register-form";
import { StudentAuthShell } from "@/features/auth/components/student-auth-shell";
import { DASHBOARD_PATH, LOGIN_PATH } from "@/features/auth/rules";
import { getCurrentUser } from "@/lib/permissions";

export const metadata: Metadata = { title: "Create your account" };

export default async function StudentRegisterPage() {
  // Already signed in (as any role): no new account, go to the own dashboard.
  const current = await getCurrentUser();
  if (current) redirect(DASHBOARD_PATH[current.user.role]);

  return (
    <StudentAuthShell
      title="Create your account"
      description="New student? Register to see your routine, homework and results."
      mobileDescription="Register to see your routine, homework and results."
      links={
        <AuthLinkLine
          text="Already registered?"
          href={LOGIN_PATH.student}
          linkText="Sign in"
        />
      }
    >
      <RegisterForm />
    </StudentAuthShell>
  );
}
