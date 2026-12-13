// P-04 Staff login (admins and teachers): PRD §3.
// Design: docs/design/screens/staff-sign-in.html (+ -mobile, -invalid-details).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLinkLine } from "@/features/auth/components/auth-link-line";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { StaffAuthShell } from "@/features/auth/components/staff-auth-shell";
import { LOGIN_PATH, safeCallbackUrl } from "@/features/auth/rules";
import { getCurrentUser } from "@/lib/permissions";

export const metadata: Metadata = { title: "Staff sign in" };

export default async function StaffLoginPage({
  searchParams,
}: PageProps<"/admin/login">) {
  const { callbackUrl: rawCallbackUrl } = await searchParams;
  const callbackUrl =
    typeof rawCallbackUrl === "string" ? rawCallbackUrl : undefined;

  // Already signed in (as any role): go to that user's own area instead.
  const current = await getCurrentUser();
  if (current) redirect(safeCallbackUrl(callbackUrl, current.user.role));

  return (
    <StaffAuthShell
      footerLink={
        <AuthLinkLine
          text="Student?"
          href={LOGIN_PATH.student}
          linkText="Sign in here"
        />
      }
    >
      <SignInForm portal="staff" callbackUrl={callbackUrl} />
    </StaffAuthShell>
  );
}
