import Link from "next/link";
import type { Role } from "@/features/auth/rules";
import { cn } from "@/lib/utils";
import { PASSWORD_PATH, PROFILE_PATH } from "../rules";

export type ProfileTab = "profile" | "password";

// The pill tab group. Each tab is a link to its own route, so a refresh or
// the Back button keeps the tab that was open.
export function ProfileTabs({
  role,
  active,
}: {
  role: Role;
  active: ProfileTab;
}) {
  const tabs = [
    { key: "profile", label: "My Profile", href: PROFILE_PATH[role] },
    { key: "password", label: "Update Password", href: PASSWORD_PATH[role] },
  ] as const;

  return (
    <nav
      aria-label="Profile sections"
      className="flex w-fit max-w-full items-center gap-1 rounded-lg bg-primary-soft p-1.5"
    >
      {tabs.map((tab) => {
        const current = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-md px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-out motion-reduce:transition-none",
              current
                ? "bg-primary text-primary-foreground hover:text-primary-foreground"
                : "text-heading hover:bg-card hover:text-heading",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
