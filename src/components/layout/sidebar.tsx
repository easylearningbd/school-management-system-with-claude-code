"use client";

import { ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useId, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import {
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
                <SidebarGroup key={item.label} group={item} />
              ) : (
                <SidebarLink
                  key={item.label}
                  item={item}
                  active={item.href === pathname}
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

// A group opens and closes; its pages are not built yet, so every child is
// disabled. When a child page exists, mark the group active as the design does.
function SidebarGroup({ group }: { group: NavGroup }) {
  const [open, setOpen] = useState(false);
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
          "cursor-pointer text-sidebar-foreground transition-colors duration-150 ease-out hover:bg-sidebar-accent motion-reduce:transition-none",
        )}
      >
        <Icon icon={group.icon} className="text-sidebar-icon" />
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
          {group.items.map((child) => (
            <UnavailableLink
              key={child.label}
              className="relative ml-8 flex h-10 items-center rounded-lg px-3 text-sm whitespace-nowrap text-sidebar-foreground"
            >
              {child.label}
            </UnavailableLink>
          ))}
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
              const href = item.kind === "link" ? item.href : undefined;
              if (!href) {
                // Groups land here too: none of their pages is built yet.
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
              const active = href === pathname;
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
