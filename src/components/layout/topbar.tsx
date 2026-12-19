"use client";

import {
  Bell,
  ExternalLink,
  Menu,
  Moon,
  PanelLeft,
  PanelLeftOpen,
  Search,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import type { ComponentProps } from "react";
import type { ShellUser } from "@/components/layout/dashboard-shell";
import { Logo } from "@/components/layout/logo";
import {
  SessionChip,
  SessionSwitcher,
} from "@/components/layout/session-switcher";
import { UserMenu } from "@/components/layout/user-menu";
import { UNAVAILABLE_TITLE } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import type { SessionBar } from "@/features/academic-session/rules";
import type { Role } from "@/features/auth/rules";
import { WEBSITE_PATH } from "@/features/website/entities";
import { cn } from "@/lib/utils";

// Top bar: desktop (xl and up) from the dashboard designs, tablet (md) from
// daily-attendance-tablet.html, phone from the *-mobile designs.

// TODO(notifications): not designed beyond the bell; the counts are the
// designs' sample values.
const UNREAD: Record<Role, number> = { admin: 3, teacher: 3, student: 2 };

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  label: string;
  icon: LucideIcon;
  unavailable?: boolean;
  badge?: number;
};

function IconButton({
  label,
  icon,
  unavailable,
  badge,
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={unavailable}
      title={unavailable ? UNAVAILABLE_TITLE : undefined}
      className={cn(
        "relative inline-flex size-10 flex-none items-center justify-center rounded-lg text-foreground",
        unavailable
          ? "cursor-not-allowed"
          : "cursor-pointer transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <Icon icon={icon} />
      {badge ? (
        <span
          aria-hidden="true"
          className="absolute top-[5px] right-[5px] h-4 min-w-4 rounded-full bg-danger px-1 text-center text-xs font-medium text-destructive-foreground shadow-[0_0_0_2px_var(--card)]"
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}

type TopbarProps = {
  role: Role;
  user: ShellUser;
  /** Admin: the switcher; teacher: the current session. Students: none. */
  session: SessionBar | null;
  /** Desktop only: the sidebar is shown as the icon rail. */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  /** Phone and tablet: open the full sidebar as a sheet. */
  onOpenMenu: () => void;
  menuOpen: boolean;
};

export function Topbar({
  role,
  user,
  session,
  collapsed,
  onToggleCollapsed,
  onOpenMenu,
  menuOpen,
}: TopbarProps) {
  const student = role === "student";
  const unread = UNREAD[role];
  return (
    <header
      className={cn(
        "relative flex h-16 items-center justify-between gap-2 border-b border-border bg-card pr-3 print:hidden",
        student ? "pl-4" : "pl-2",
        "md:px-4 xl:h-auto xl:min-h-16 xl:flex-wrap xl:gap-3 xl:px-6",
      )}
    >
      <div className="flex min-w-0 items-center gap-1 xl:gap-3">
        {student ? (
          <Logo className="h-6 md:hidden" />
        ) : (
          <>
            <IconButton
              label="Open menu"
              icon={Menu}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={onOpenMenu}
              className="md:hidden"
            />
            <Image
              src="/brand/sunrise-school-mark.svg"
              alt="Sunrise School"
              width={32}
              height={32}
              loading="eager"
              className="block size-8 md:hidden"
            />
          </>
        )}
        <IconButton
          label="Expand sidebar"
          icon={PanelLeftOpen}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onOpenMenu}
          className="hidden md:inline-flex xl:hidden"
        />
        <IconButton
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          icon={collapsed ? PanelLeftOpen : PanelLeft}
          onClick={onToggleCollapsed}
          className="hidden xl:inline-flex"
        />
        {student ? null : (
          <>
            <IconButton
              label="Search pages"
              icon={Search}
              unavailable
              className="hidden md:inline-flex xl:hidden"
            />
            <label
              title={UNAVAILABLE_TITLE}
              className="hidden h-10 w-80 max-w-full cursor-not-allowed items-center gap-2 rounded-lg border border-input bg-card pr-2 pl-3 text-muted-foreground xl:flex"
            >
              <Icon icon={Search} size={16} />
              <input
                type="search"
                aria-label="Search pages"
                placeholder="e.g. Collect fees"
                disabled
                className="h-9 min-w-0 flex-1 cursor-not-allowed border-0 bg-transparent p-0 text-sm text-foreground outline-none"
              />
              <kbd className="inline-flex h-[22px] items-center rounded border border-border bg-muted px-1.5 font-sans text-xs font-medium text-foreground">
                ⌘K
              </kbd>
            </label>
          </>
        )}
      </div>

      <div className="flex items-center gap-0.5 md:gap-1 xl:gap-2">
        {role === "admin" && session ? (
          <SessionSwitcher bar={session} className="hidden md:inline-flex" />
        ) : null}
        {role === "teacher" && session ? (
          <SessionChip bar={session} className="hidden md:inline-flex" />
        ) : null}
        {role === "admin" ? (
          <a
            href={WEBSITE_PATH.home}
            target="_blank"
            rel="noopener"
            className="hidden min-h-10 items-center gap-1 px-1 text-sm font-medium whitespace-nowrap text-link hover:text-link-hover xl:inline-flex"
          >
            View website
            <span className="sr-only">(opens in a new tab)</span>
            <Icon icon={ExternalLink} size={16} />
          </a>
        ) : null}
        {student ? null : (
          <>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px flex-none bg-border xl:block"
            />
            <IconButton
              label="Search pages"
              icon={Search}
              unavailable
              className="md:hidden"
            />
          </>
        )}
        {/* TODO(OQ-32): dark theme is planned for the last phase (PRD §9). */}
        <IconButton
          label="Switch to dark theme"
          icon={Moon}
          unavailable
          className={student ? undefined : "hidden md:inline-flex"}
        />
        <IconButton
          label={`Notifications, ${unread} unread`}
          icon={Bell}
          unavailable
          badge={unread}
        />
        <UserMenu user={user} role={role} />
      </div>
    </header>
  );
}
