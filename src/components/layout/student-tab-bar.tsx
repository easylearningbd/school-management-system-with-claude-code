"use client";

import { ChevronRight, Ellipsis, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  currentLinkHref,
  STUDENT_MORE,
  STUDENT_TABS,
} from "@/components/layout/nav-config";
import { UnavailableLink } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

// Student phone navigation: docs/design/screens/student-shell-menus-and-mobile-more-sheet.html.

const TAB = "relative flex h-16 flex-col items-center justify-center gap-1";

function ActiveMark() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-0 left-1/2 -ml-4 h-[3px] w-8 rounded-b-[3px] bg-brand"
    />
  );
}

type StudentTabBarProps = {
  moreOpen: boolean;
  onToggleMore: () => void;
  /** Called when a link is followed, so the More sheet can close. */
  onNavigate?: () => void;
  className?: string;
};

export function StudentTabBar({
  moreOpen,
  onToggleMore,
  onNavigate,
  className,
}: StudentTabBarProps) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "grid grid-cols-5 border-t border-border bg-card",
        className,
      )}
    >
      {STUDENT_TABS.map((tab) => {
        const label = <span className="text-xs font-medium">{tab.label}</span>;
        if (!tab.href) {
          return (
            <UnavailableLink
              key={tab.label}
              className={cn(TAB, "text-muted-foreground")}
            >
              <Icon icon={tab.icon} />
              {label}
            </UnavailableLink>
          );
        }
        // While More is open it is the current tab, as the design shows.
        const active = tab.href === pathname && !moreOpen;
        return (
          <Link
            key={tab.label}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(TAB, active ? "text-link" : "text-muted-foreground")}
          >
            {active ? <ActiveMark /> : null}
            <Icon icon={tab.icon} />
            {label}
          </Link>
        );
      })}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        onClick={onToggleMore}
        className={cn(
          TAB,
          "cursor-pointer",
          moreOpen ? "text-link" : "text-muted-foreground",
        )}
      >
        {moreOpen ? <ActiveMark /> : null}
        <Icon icon={Ellipsis} />
        <span className="text-xs font-medium">More</span>
      </button>
    </nav>
  );
}

const MORE_ITEM = "flex h-12 items-center gap-3 rounded-lg px-3 text-sm";

/**
 * The sheet above the tab bar with the pages that have no tab. A built page
 * is a link that closes the sheet; the current page's is marked; the others
 * are shown but unavailable, as in the sidebar.
 */
export function MoreSheetPanel({ onClose }: { onClose: () => void }) {
  const current = currentLinkHref("student", usePathname());
  return (
    <div className="rounded-t-xl bg-popover px-3 pt-2 pb-3 shadow-xl">
      <span
        aria-hidden="true"
        className="mx-auto mb-2 block h-1 w-9 rounded-full bg-input"
      />
      <div className="flex items-center justify-between px-3 pt-1 pb-2">
        <h2 className="text-lg font-semibold">More</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="relative inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg text-foreground transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none"
        >
          <Icon icon={X} />
        </button>
      </div>
      {STUDENT_MORE.map((item) => {
        const content = (
          <>
            <Icon icon={item.icon} className="text-muted-foreground" />
            <span className="flex-1">{item.label}</span>
            <Icon
              icon={ChevronRight}
              size={16}
              className="text-muted-foreground"
            />
          </>
        );
        if (!item.href) {
          return (
            <UnavailableLink
              key={item.label}
              className={cn(MORE_ITEM, "text-popover-foreground")}
            >
              {content}
            </UnavailableLink>
          );
        }
        const active = item.href === current;
        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onClose}
            className={cn(
              MORE_ITEM,
              "transition-colors duration-150 ease-out hover:bg-accent motion-reduce:transition-none",
              active ? "bg-accent text-link" : "text-popover-foreground",
            )}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
}
