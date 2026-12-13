// P-05 Student login: PRD §3. Design: docs/design/screens/student-sign-in.html
// (+ -mobile). Admission number became Email (Phase 1 decision).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLinkLine } from "@/features/auth/components/auth-link-line";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { StudentAuthShell } from "@/features/auth/components/student-auth-shell";
import { LOGIN_PATH, safeCallbackUrl } from "@/features/auth/rules";
import { getCurrentUser } from "@/lib/permissions";

export const metadata: Metadata = { title: "Student sign in" };

export default async function StudentLoginPage({
  searchParams,
}: PageProps<"/login">) {
  const { callbackUrl: rawCallbackUrl } = await searchParams;
  const callbackUrl =
    typeof rawCallbackUrl === "string" ? rawCallbackUrl : undefined;

  // Already signed in (as any role): go to that user's own area instead.
  const current = await getCurrentUser();
  if (current) redirect(safeCallbackUrl(callbackUrl, current.user.role));

  return (
    <StudentAuthShell
      title="Student sign in"
      description="Good morning. Sign in to see your routine, homework and results."
      mobileTitle="Good morning"
      mobileDescription="Sign in to see your routine, homework and results."
      links={
        <>
          <AuthLinkLine
            text="New student?"
            href="/register"
            linkText="Create an account"
          />
          <AuthLinkLine
            text="Are you a teacher?"
            href={LOGIN_PATH.staff}
            linkText="Staff login"
          />
        </>
      }
    >
      <SignInForm portal="student" callbackUrl={callbackUrl} />
    </StudentAuthShell>
  );
}
