import type { ReactNode } from "react";
import { UnavailableLink } from "@/components/shared/unavailable";
import type { SocialLink, SocialNetwork } from "@/features/website/content";
import { cn } from "@/lib/utils";

// Lucide has no brand icons, so the four networks of the design are drawn
// here as outlines in Lucide's style (24×24, 1.75 stroke, currentColor).
const PATHS: Record<SocialNetwork, ReactNode> = {
  facebook: (
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  ),
  twitter: (
    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z" />
  ),
  pinterest: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m10.4 21.6 1.9-7.6" />
      <path d="M10.9 13.8c.5.8 1.4 1.2 2.4 1.2 2.6 0 4.2-2.3 4.2-5.1 0-2.6-2.2-4.5-5.3-4.5-3.5 0-5.5 2.4-5.5 4.9 0 1.2.5 2.3 1.3 2.8" />
    </>
  ),
  instagram: (
    <>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <path d="M17.5 6.5h.01" />
    </>
  ),
};

export function SocialIcon({
  network,
  className,
}: {
  network: SocialNetwork;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-4 flex-none", className)}
    >
      {PATHS[network]}
    </svg>
  );
}

type SocialLinksProps = {
  links: readonly SocialLink[];
  /** Each link's box, e.g. a round button in the footer. */
  itemClassName?: string;
  className?: string;
};

/**
 * The school's social profiles. One without a URL yet is an unavailable
 * link ("Not available yet"), never "#".
 */
export function SocialLinks({
  links,
  itemClassName,
  className,
}: SocialLinksProps) {
  return (
    <ul
      aria-label="Social media"
      className={cn("flex items-center", className)}
    >
      {links.map((link) => (
        <li key={link.network}>
          {link.href ? (
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={link.label}
              className={itemClassName}
            >
              <SocialIcon network={link.network} />
            </a>
          ) : (
            <UnavailableLink aria-label={link.label} className={itemClassName}>
              <SocialIcon network={link.network} />
            </UnavailableLink>
          )}
        </li>
      ))}
    </ul>
  );
}
