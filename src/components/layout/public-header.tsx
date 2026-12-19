import { ChevronDown, Mail, Phone, Sun } from "lucide-react";
import Link from "next/link";
import { PublicNav } from "@/components/layout/public-nav";
import { SocialLinks } from "@/components/layout/social-icons";
import { unavailableProps } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import { CONTACT, SOCIAL_LINKS } from "@/features/website/content";
import { WEBSITE_PATH } from "@/features/website/entities";

const TOP_LINK =
  "inline-flex min-h-10 items-center gap-2 text-sidebar-foreground transition-colors duration-150 ease-out hover:text-white motion-reduce:transition-none";

/**
 * The dark top bar (homepage.png): phone, email, the theme toggle and the
 * language menu (neither exists yet), the social icons and Login. Phones keep
 * the social icons and Login only.
 */
function TopBar() {
  return (
    <div className="on-dark bg-sidebar text-sm text-sidebar-foreground">
      <div className="mx-auto flex min-h-11 max-w-312 items-center gap-6 px-4 sm:px-6">
        <div className="hidden items-center gap-6 md:flex">
          <a
            href={`tel:${CONTACT.phone.replace(/[^\d+]/g, "")}`}
            className={TOP_LINK}
          >
            <Icon icon={Phone} size={16} />
            {CONTACT.phone}
          </a>
          <a href={`mailto:${CONTACT.email}`} className={TOP_LINK}>
            <Icon icon={Mail} size={16} />
            {CONTACT.email}
          </a>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <button
            type="button"
            aria-label="Switch theme"
            {...unavailableProps}
            className="hidden size-8 cursor-not-allowed items-center justify-center rounded-lg text-sidebar-foreground md:inline-flex"
          >
            <Icon icon={Sun} size={16} />
          </button>
          <button
            type="button"
            aria-label="Language: English"
            {...unavailableProps}
            className="hidden h-8 cursor-not-allowed items-center gap-1.5 rounded-lg border border-sidebar-border bg-sidebar-accent px-3 text-xs font-medium text-sidebar-foreground md:inline-flex"
          >
            English
            <Icon icon={ChevronDown} size={16} />
          </button>
          <SocialLinks
            links={SOCIAL_LINKS}
            className="gap-1"
            itemClassName="inline-flex size-8 items-center justify-center rounded-lg text-sidebar-foreground"
          />
          <span aria-hidden="true" className="h-5 w-px bg-white/20" />
          <Link href={WEBSITE_PATH.login} className={TOP_LINK}>
            Login
          </Link>
        </div>
      </div>
    </div>
  );
}

/** The public pages' header: the top bar, then the sticky navbar. */
export function PublicHeader() {
  return (
    <>
      <TopBar />
      <PublicNav />
    </>
  );
}
