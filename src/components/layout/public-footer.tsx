import Link from "next/link";
import { BackToTop } from "@/components/layout/back-to-top";
import { Logo } from "@/components/layout/logo";
import { SocialLinks } from "@/components/layout/social-icons";
import {
  UNAVAILABLE_TITLE,
  UnavailableLink,
} from "@/components/shared/unavailable";
import { Button } from "@/components/ui/button";
import { FOOTER, SOCIAL_LINKS } from "@/features/website/content";
import {
  FOOTER_MENUS,
  FOOTER_PAGES,
  type SiteLink,
} from "@/features/website/entities";
import { todayAtSchool } from "@/lib/format";
import { SCHOOL_INFO } from "@/lib/school";

const LINK =
  "text-sm text-sidebar-foreground transition-colors duration-150 ease-out hover:text-white motion-reduce:transition-none";

function LinkColumn({
  title,
  links,
}: {
  title: string;
  links: readonly SiteLink[];
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-sans text-[11px] leading-4 font-semibold tracking-[0.08em] text-sidebar-icon uppercase">
        {title}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {links.map((link) => (
          <li key={link.label}>
            {link.href ? (
              <Link href={link.href} className={LINK}>
                {link.label}
              </Link>
            ) : (
              <UnavailableLink className="text-sm text-sidebar-foreground">
                {link.label}
              </UnavailableLink>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The dark footer of the public pages (homepage.png, home.html): the logo
 * and a short description, Menus, Pages, the newsletter box (not built yet)
 * with the social icons, and the copyright line.
 */
export function PublicFooter() {
  // The school's year; a static page gets it when it is built.
  const year = todayAtSchool().slice(0, 4);
  const { newsletter } = FOOTER;

  return (
    <footer className="on-dark bg-sidebar text-sidebar-foreground">
      <div className="mx-auto max-w-312 px-4 sm:px-6">
        <div className="grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.5fr]">
          <div className="flex flex-col gap-4">
            <Logo variant="white" className="h-7 self-start" />
            <p className="text-sm text-sidebar-foreground">
              {FOOTER.description}
            </p>
          </div>
          <LinkColumn title="Menus" links={FOOTER_MENUS} />
          <LinkColumn title="Pages" links={FOOTER_PAGES} />
          <div className="flex flex-col gap-4">
            <h2 className="font-sans text-[11px] leading-4 font-semibold tracking-[0.08em] text-sidebar-icon uppercase">
              {newsletter.title}
            </h2>
            <p className="text-sm text-sidebar-foreground">{newsletter.text}</p>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                readOnly
                aria-disabled="true"
                title={UNAVAILABLE_TITLE}
                placeholder={newsletter.placeholder}
                className="h-10 min-w-0 flex-1 cursor-not-allowed rounded-lg border border-sidebar-border bg-sidebar-accent px-3 text-sm text-sidebar-foreground placeholder:text-sidebar-icon"
              />
              <Button size="lg" unavailable>
                {newsletter.button}
              </Button>
            </div>
            <SocialLinks
              links={SOCIAL_LINKS}
              className="gap-2"
              itemClassName="inline-flex size-9 items-center justify-center rounded-full border border-sidebar-border bg-sidebar-accent text-sidebar-foreground"
            />
          </div>
        </div>
        <p className="border-t border-sidebar-border py-6 text-center text-sm text-sidebar-foreground">
          © {year} {SCHOOL_INFO.name}. All Rights Reserved.
        </p>
      </div>
      <BackToTop />
    </footer>
  );
}
