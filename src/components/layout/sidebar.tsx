"use client";

import { ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useId, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import {
  currentChildHref,
  currentLinkHref,
  isGroupActive,
  NAV,
  type NavGroup,
  type NavLink,
} from "@/components/layout/nav-config";
import {
  UNAVAILABLE_TITLE,
  unavailableProps,
  UnavailableLink,
} from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import type { Role } from "@/features/auth/rules";
import { cn } from "@/lib/utils";

// The dark sidebar (264px) and its collapsed icon rail (76px), from the shell
// designs and docs/design/screens/daily-attendance-tablet.html.

const ITEM =
  "relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm";
const OVERLINE = "text-[11px]/4 font-semibold tracking-[0.08em] uppercase";

type SidebarProps = {
  role: Role;
  className?: string;
  /** Extra control in the logo bar, e.g. the sheet's close button. */
  headerAction?: ReactNode;
  /** Called when a link is followed, so a sheet can close. */
  onNavigate?: () => void;
};

export function Sidebar({
  role,
  className,
  headerAction,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname();
  const currentLink = currentLinkHref(role, pathname);
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "on-dark flex w-[264px] flex-none flex-col border-r border-sidebar-border bg-sidebar",
        className,
      )}
    >
      <div className="box-content flex h-16 flex-none items-center justify-between gap-2 border-b border-sidebar-border px-5">
        <Logo variant="white" className="h-[26px]" />
        {headerAction}
      </div>
      <div className="flex flex-col gap-0.5 p-3">
        {NAV[role].map((section, index) => (
          <Fragment key={section.label ?? index}>
            {section.label ? (
              <p className={cn(OVERLINE, "px-3 pt-4 pb-2 text-sidebar-icon")}>
                {section.label}
              </p>
            ) : null}
            {section.items.map((item) =>
              item.kind === "group" ? (
                <SidebarGroup
                  key={item.label}
                  group={item}
                  pathname={pathname}
                  onNavigate={onNavigate}
                />
              ) : (
                <SidebarLink
                  key={item.label}
                  item={item}
                  active={item.href !== undefined && item.href === currentLink}
                  onNavigate={onNavigate}
                />
              ),
            )}
          </Fragment>
        ))}
      </div>
    </nav>
  );
}

function SidebarLink({
  item,
  active,
  onNavigate,
}: {
  item: NavLink;
  active: boolean;
  onNavigate?: () => void;
}) {
  if (!item.href) {
    return (
      <UnavailableLink className={cn(ITEM, "text-sidebar-foreground")}>
        <Icon icon={item.icon} className="text-sidebar-icon" />
        <span className="whitespace-nowrap">{item.label}</span>
      </UnavailableLink>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        ITEM,
        active
          ? "bg-sidebar-active font-medium text-sidebar-active-foreground"
          : "text-sidebar-foreground hover:bg-sidebar-accent",
      )}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="absolute top-2 left-0 h-6 w-[3px] rounded-r-[3px] bg-sidebar-primary"
        />
      ) : null}
      <Icon
        icon={item.icon}
        className={active ? "text-sidebar-active-icon" : "text-sidebar-icon"}
      />
      <span className="whitespace-nowrap">{item.label}</span>
    </Link>
  );
}

const CHILD =
  "relative ml-8 flex h-10 items-center rounded-lg px-3 text-sm whitespace-nowrap";

// A group opens and closes. Built pages are links; the rest stay disabled.
// While one of its pages is open the group is drawn active and opens by
// itself (admin-shell-navigation-and-menus.html).
function SidebarGroup({
  group,
  pathname,
  onNavigate,
}: {
  group: NavGroup;
  pathname: string;
  onNavigate?: () => void;
}) {
  const active = isGroupActive(group, pathname);
  const currentHref = currentChildHref(group, pathname);
  const [open, setOpen] = useState(active);
  // Arriving on one of its pages opens the group; leaving keeps it as it is.
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setOpen(true);
  }
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          ITEM,
          "cursor-pointer transition-colors duration-150 ease-out hover:bg-sidebar-accent motion-reduce:transition-none",
          active
            ? "font-medium text-sidebar-active-foreground"
            : "text-sidebar-foreground",
        )}
      >
        <Icon
          icon={group.icon}
          className={active ? "text-sidebar-active-icon" : "text-sidebar-icon"}
        />
        <span className="whitespace-nowrap">{group.label}</span>
        <Icon
          icon={ChevronRight}
          size={16}
          className={cn("ml-auto text-sidebar-icon", open && "rotate-90")}
        />
      </button>
      {open ? (
        <div id={id} className="relative flex flex-col gap-0.5 py-0.5">
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 left-[21px] w-px bg-sidebar-border"
          />
          {group.items.map((child) => {
            if (!child.href) {
              return (
                <UnavailableLink
                  key={child.label}
                  className={cn(CHILD, "text-sidebar-foreground")}
                >
                  {child.label}
                </UnavailableLink>
              );
            }
            const current = child.href === currentHref;
            return (
              <Link
                key={child.label}
                href={child.href}
                aria-current={current ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  CHILD,
                  current
                    ? "bg-sidebar-active font-medium text-sidebar-active-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent",
                )}
              >
                {current ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 -left-3.25 h-5 w-[3px] rounded-[3px] bg-sidebar-primary"
                  />
                ) : null}
                {child.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

const RAIL_ITEM =
  "relative mx-auto flex size-11 items-center justify-center rounded-lg";

/** The collapsed sidebar: icons only, one per page or group. */
export function SidebarRail({
  role,
  className,
}: {
  role: Role;
  className?: string;
}) {
  const pathname = usePathname();
  const currentLink = currentLinkHref(role, pathname);
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "on-dark flex w-[76px] flex-none flex-col border-r border-sidebar-border bg-sidebar",
        className,
      )}
    >
      <div className="box-content flex h-16 items-center justify-center border-b border-sidebar-border">
        <Image
          src="/brand/sunrise-school-mark.svg"
          alt="Sunrise School"
          width={32}
          height={32}
          loading="eager"
          className="block size-8"
        />
      </div>
      <div className="flex flex-col gap-1 px-4 py-3">
        {NAV[role].map((section, index) => (
          <Fragment key={section.label ?? index}>
            {index > 0 ? (
              <span
                aria-hidden="true"
                className="mx-auto my-2 block h-px w-8 bg-sidebar-border"
              />
            ) : null}
            {section.items.map((item) => {
              // A group's icon opens its first built page, and is active
              // while any of its pages is open.
              const href =
                item.kind === "link"
                  ? item.href
                  : item.items.find((child) => child.href)?.href;
              if (!href) {
                return (
                  <span
                    key={item.label}
                    role="link"
                    aria-label={item.label}
                    {...unavailableProps}
                    // Icons alone do not say what they are: name the page too.
                    title={`${item.label}: ${UNAVAILABLE_TITLE.toLowerCase()}`}
                    className={cn(
                      RAIL_ITEM,
                      "cursor-not-allowed text-sidebar-icon",
                    )}
                  >
                    <Icon icon={item.icon} />
                  </span>
                );
              }
              const active =
                item.kind === "link"
                  ? href === currentLink
                  : isGroupActive(item, pathname);
              return (
                <Link
                  key={item.label}
                  href={href}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    RAIL_ITEM,
                    active
                      ? "bg-sidebar-active text-sidebar-active-icon"
                      : "text-sidebar-icon hover:bg-sidebar-accent",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 -left-4 h-6 w-[3px] rounded-r-[3px] bg-sidebar-primary"
                    />
                  ) : null}
                  <Icon icon={item.icon} />
                </Link>
              );
            })}
          </Fragment>
        ))}
      </div>
    </nav>
  );
}
