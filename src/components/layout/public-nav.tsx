"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/layout/logo";
import { Sheet } from "@/components/layout/sheet";
import { UnavailableLink } from "@/components/shared/unavailable";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  ADMISSION_LINK,
  MAIN_NAV,
  WEBSITE_PATH,
  type SiteLink,
} from "@/features/website/entities";
import { isActiveLink } from "@/features/website/rules";
import { SCHOOL_INFO } from "@/lib/school";
import { cn } from "@/lib/utils";

/** A desktop navbar link (home.html): the active one is underlined in brand. */
function BarLink({ link, pathname }: { link: SiteLink; pathname: string }) {
  const base =
    "relative flex h-18 items-center text-sm font-medium text-foreground";
  if (!link.href) {
    return <UnavailableLink className={base}>{link.label}</UnavailableLink>;
  }
  const active = isActiveLink(pathname, link.href);
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        base,
        "transition-colors duration-150 ease-out hover:text-heading motion-reduce:transition-none",
        active && "font-semibold text-heading",
      )}
    >
      {link.label}
      {active ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-[3px] bg-brand"
        />
      ) : null}
    </Link>
  );
}

/** A link of the phone menu; clicking it closes the menu. */
function MenuLink({
  link,
  pathname,
  onNavigate,
}: {
  link: SiteLink;
  pathname: string;
  onNavigate: () => void;
}) {
  const base = "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium";
  if (!link.href) {
    return (
      <UnavailableLink className={cn(base, "text-muted-foreground")}>
        {link.label}
      </UnavailableLink>
    );
  }
  const active = isActiveLink(pathname, link.href);
  return (
    <Link
      href={link.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        base,
        "transition-colors duration-150 ease-out motion-reduce:transition-none",
        active
          ? "bg-primary-soft font-semibold text-link"
          : "text-foreground hover:bg-accent hover:text-heading",
      )}
    >
      {link.label}
    </Link>
  );
}

/**
 * The white, sticky navbar of the public pages: the logo, the links and the
 * Online Admission button; below lg a menu button opens the same links in a
 * sheet, which closes on a link, the X, the dim layer or Escape.
 */
export function PublicNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const admissionCurrent = isActiveLink(pathname, ADMISSION_LINK.href)
    ? "page"
    : undefined;

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card">
      <div className="mx-auto flex min-h-18 max-w-312 items-center justify-between gap-6 px-4 sm:px-6">
        <Link
          href={WEBSITE_PATH.home}
          aria-label={`${SCHOOL_INFO.name} home`}
          className="flex flex-none"
        >
          <Logo className="h-7" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 lg:flex">
          <ul className="flex items-center gap-8">
            {MAIN_NAV.map((link) => (
              <li key={link.label}>
                <BarLink link={link} pathname={pathname} />
              </li>
            ))}
          </ul>
          <ButtonLink
            href={ADMISSION_LINK.href}
            size="lg"
            aria-current={admissionCurrent}
          >
            {ADMISSION_LINK.label}
          </ButtonLink>
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <ButtonLink
            href={ADMISSION_LINK.href}
            size="lg"
            aria-current={admissionCurrent}
            className="hidden sm:inline-flex"
          >
            {ADMISSION_LINK.label}
          </ButtonLink>
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-heading transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none"
          >
            <Icon icon={Menu} />
          </button>
        </div>
      </div>

      <Sheet
        open={open}
        onClose={close}
        label="Menu"
        className="inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto bg-card shadow-xl"
      >
        <div className="flex min-h-18 items-center justify-between gap-4 border-b border-border px-4">
          <Logo className="h-6" />
          <button
            type="button"
            aria-label="Close menu"
            onClick={close}
            className="-mr-2 inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg text-heading transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none"
          >
            <Icon icon={X} />
          </button>
        </div>
        <nav aria-label="Main" className="flex flex-col gap-4 p-4">
          <ul className="flex flex-col gap-1">
            {MAIN_NAV.map((link) => (
              <li key={link.label}>
                <MenuLink link={link} pathname={pathname} onNavigate={close} />
              </li>
            ))}
          </ul>
          <ButtonLink
            href={ADMISSION_LINK.href}
            size="lg"
            onClick={close}
            aria-current={admissionCurrent}
          >
            {ADMISSION_LINK.label}
          </ButtonLink>
        </nav>
      </Sheet>
    </header>
  );
}
