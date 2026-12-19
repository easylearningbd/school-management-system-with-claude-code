// The public website's pages and its header and footer links (PRD §4.2).
// News, Events, Notices, Contact Us and the policy pages have no design yet
// (OQ-30): they are listed without an href and shown as unavailable links.

export const WEBSITE_PATH = {
  home: "/",
  about: "/about",
  onlineAdmission: "/online-admission",
  login: "/login",
} as const;

/** A link of the public site; no href = its page doesn't exist yet. */
export type SiteLink = { label: string; href?: string };

/** The navbar, left to right; "Online Admission" is its own button. */
export const MAIN_NAV: readonly SiteLink[] = [
  { label: "Home", href: WEBSITE_PATH.home },
  { label: "About", href: WEBSITE_PATH.about },
  { label: "News" },
  { label: "Events" },
  { label: "Notices" },
  { label: "Contact Us" },
];

export const ADMISSION_LINK = {
  label: "Online Admission",
  href: WEBSITE_PATH.onlineAdmission,
} as const;

/** The footer's "Menus" column. */
export const FOOTER_MENUS: readonly SiteLink[] = [
  { label: "Home", href: WEBSITE_PATH.home },
  { label: "About", href: WEBSITE_PATH.about },
  { label: "News" },
  { label: "Events" },
];

/** The footer's "Pages" column; "Our Missions" is the About page. */
export const FOOTER_PAGES: readonly SiteLink[] = [
  { label: "Privacy Policy" },
  { label: "Support Policy" },
  { label: "Terms & Conditions" },
  { label: "Our Missions", href: WEBSITE_PATH.about },
];
