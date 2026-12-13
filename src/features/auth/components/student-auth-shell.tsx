import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { SunriseIllustration } from "@/features/auth/components/sunrise-illustration";

// Layout of docs/design/screens/student-sign-in.html (desktop, md and up) and
// student-sign-in-mobile.html (below md). One form in the DOM; the pieces
// whose position differs (logo, title, links) render once per layout and the
// other copy is display:none, so assistive tech meets each only once.
type StudentAuthShellProps = {
  title: string;
  description: string;
  /** Shorter heading on phones, e.g. "Good morning". Defaults to the title. */
  mobileTitle?: string;
  mobileDescription?: string;
  /** "Are you a teacher? Staff login" style lines under the form. */
  links: ReactNode;
  children: ReactNode;
};

export function StudentAuthShell({
  title,
  description,
  mobileTitle = title,
  mobileDescription = description,
  links,
  children,
}: StudentAuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-card md:items-center md:gap-6 md:bg-background md:px-6 md:py-10">
      <Logo className="hidden h-8 md:block" />
      {/* 442px: the design sets max-width 440px on a content-box card, so its
          1px borders sit outside that width. */}
      <div className="flex w-full flex-1 flex-col md:max-w-[442px] md:flex-none md:overflow-hidden md:rounded-xl md:border md:border-border md:bg-card md:shadow-card">
        <div className="relative h-[236px] flex-none overflow-hidden bg-primary-soft md:h-[168px]">
          <div className="absolute inset-x-0 top-11 bottom-0 md:top-0">
            <SunriseIllustration tone="light" className="block size-full" />
          </div>
          <div className="relative p-5 md:hidden">
            <Logo className="h-6" />
          </div>
        </div>
        <main className="relative -mt-4 flex flex-1 flex-col gap-5 rounded-t-xl bg-card px-5 py-6 md:mt-0 md:gap-6 md:rounded-none md:p-8">
          <div className="flex flex-col gap-1 md:gap-2">
            <h1 className="text-2xl font-bold md:text-3xl">
              <span className="md:hidden">{mobileTitle}</span>
              <span className="hidden md:inline">{title}</span>
            </h1>
            <p className="text-sm text-muted-foreground md:text-base">
              <span className="md:hidden">{mobileDescription}</span>
              <span className="hidden md:inline">{description}</span>
            </p>
          </div>
          {children}
          <div className="mt-auto md:hidden">
            <div aria-hidden="true" className="h-px bg-border" />
            <div className="flex flex-col gap-2 pt-3">{links}</div>
          </div>
        </main>
      </div>
      <div className="hidden flex-col gap-2 md:flex">{links}</div>
      <p className="hidden text-xs text-muted-foreground md:mt-auto md:block">
        © 2026 Sunrise School
      </p>
    </div>
  );
}
