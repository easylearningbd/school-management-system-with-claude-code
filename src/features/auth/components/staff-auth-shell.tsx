import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { SunriseIllustration } from "@/features/auth/components/sunrise-illustration";

// Layout of docs/design/screens/staff-sign-in.html (desktop, md and up: the
// form beside a dark panel) and staff-sign-in-mobile.html (below md: a dark
// header above the form). One form in the DOM.
type StaffAuthShellProps = {
  /** The "Student? Sign in here" line under the form. */
  footerLink: ReactNode;
  children: ReactNode;
};

const TAGLINE = "Every day is a new beginning";

export function StaffAuthShell({ footerLink, children }: StaffAuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-card md:flex-row md:flex-wrap">
      <div className="on-dark relative h-[248px] flex-none overflow-hidden bg-sidebar md:hidden">
        <div className="absolute inset-x-0 top-[70px] bottom-0">
          <SunriseIllustration tone="dark" className="block size-full" />
        </div>
        <div className="relative flex flex-col gap-3.5 p-5">
          <Logo variant="white" className="h-6 self-start" />
          <p className="font-display text-xl font-semibold tracking-[-0.01em] text-sidebar-active-foreground">
            {TAGLINE}
          </p>
        </div>
      </div>

      <main className="flex flex-1 flex-col bg-card px-5 py-6 md:min-h-screen md:flex-[1_1_560px] md:px-10 md:py-8">
        <Logo className="hidden h-[30px] self-start md:block" />
        <div className="flex flex-1 md:items-center md:justify-center md:py-10">
          <div className="flex w-full flex-col gap-5 md:max-w-[400px] md:gap-6">
            <div className="flex flex-col gap-1 md:gap-2">
              <h1 className="text-2xl font-bold md:text-3xl">Staff sign in</h1>
              <p className="text-sm text-muted-foreground md:text-base">
                For admins and teachers. Use your school email or username.
              </p>
            </div>
            {children}
            <div
              aria-hidden="true"
              className="hidden h-px bg-border md:block"
            />
            {footerLink}
          </div>
        </div>
        <p className="hidden text-xs text-muted-foreground md:block">
          © 2026 Sunrise School · Need help? Call the school office on +880
          1700-000148
        </p>
      </main>

      <aside className="on-dark hidden min-h-screen flex-col overflow-hidden bg-sidebar md:flex md:flex-[1_1_560px]">
        <div className="flex flex-col gap-4 px-14 pt-12">
          <p className="text-[11px]/4 font-semibold tracking-[0.08em] text-sidebar-icon uppercase">
            Staff portal
          </p>
          <h2 className="max-w-[460px] text-4xl font-extrabold text-sidebar-active-foreground">
            {TAGLINE}
          </h2>
          <p className="max-w-[440px] text-base text-sidebar-foreground">
            Attendance, routines, marks and fees for Sunrise School, in one calm
            place.
          </p>
        </div>
        <div className="mt-8 min-h-[320px] flex-1">
          <SunriseIllustration tone="dark" className="block size-full" />
        </div>
      </aside>
    </div>
  );
}
