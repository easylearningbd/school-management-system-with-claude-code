"use client";

import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Sheet } from "@/components/layout/sheet";
import { Sidebar, SidebarRail } from "@/components/layout/sidebar";
import {
  MoreSheetPanel,
  StudentTabBar,
} from "@/components/layout/student-tab-bar";
import { Topbar } from "@/components/layout/topbar";
import { Icon } from "@/components/ui/icon";
import type { SessionBar } from "@/features/academic-session/rules";
import type { Role } from "@/features/auth/rules";
import { cn } from "@/lib/utils";

// The signed-in frame shared by the three dashboards: sidebar, top bar and
// page area. Widths:
//   phone (< md):  top bar only; admin and teacher open the sidebar as a
//                  sheet, students use the tab bar and its More sheet
//   tablet (md):   76px icon rail; "Expand sidebar" opens the sheet
//   desktop (xl):  264px sidebar, which can collapse to the rail
// Printed, only the page area shows (PRD §8.3 printable pages).

export type ShellUser = { name: string; email: string; initials: string };

type DashboardShellProps = {
  role: Role;
  user: ShellUser;
  /** The top bar's session: admins switch it, teachers see it. */
  session?: SessionBar;
  children: ReactNode;
};

export function DashboardShell({
  role,
  user,
  session,
  children,
}: DashboardShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const student = role === "student";

  // A sheet belongs to the narrow layouts: close it when the window widens
  // past them, or it would cover a page that no longer needs it.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 80rem)");
    const tablet = window.matchMedia("(min-width: 48rem)");
    const onDesktop = (event: MediaQueryListEvent) =>
      event.matches && setMenuOpen(false);
    const onTablet = (event: MediaQueryListEvent) =>
      event.matches && setMoreOpen(false);
    desktop.addEventListener("change", onDesktop);
    tablet.addEventListener("change", onTablet);
    return () => {
      desktop.removeEventListener("change", onDesktop);
      tablet.removeEventListener("change", onTablet);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const closeMore = () => setMoreOpen(false);

  return (
    <div className="flex min-h-screen bg-background print:block print:min-h-0 print:bg-white">
      <Sidebar
        role={role}
        className={cn(collapsed ? "hidden" : "hidden xl:flex", "print:hidden")}
      />
      <SidebarRail
        role={role}
        className={cn(
          collapsed ? "hidden md:flex" : "hidden md:flex xl:hidden",
          "print:hidden",
        )}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          role={role}
          user={user}
          session={session ?? null}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
          onOpenMenu={() => setMenuOpen(true)}
          menuOpen={menuOpen}
        />
        <main className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6 print:block print:p-0">
          {children}
        </main>
        {student ? (
          <StudentTabBar
            moreOpen={moreOpen}
            onToggleMore={() => setMoreOpen((value) => !value)}
            className="sticky bottom-0 z-30 md:hidden print:hidden"
          />
        ) : null}
      </div>

      <Sheet
        open={menuOpen}
        onClose={closeMenu}
        label="Main menu"
        className="inset-y-0 left-0 overflow-y-auto"
      >
        <Sidebar
          role={role}
          onNavigate={closeMenu}
          className="min-h-full"
          headerAction={
            <button
              type="button"
              aria-label="Close menu"
              onClick={closeMenu}
              className="-mr-2 inline-flex size-10 flex-none cursor-pointer items-center justify-center rounded-lg text-sidebar-foreground transition-colors duration-150 ease-out hover:bg-sidebar-accent motion-reduce:transition-none"
            >
              <Icon icon={X} />
            </button>
          }
        />
      </Sheet>

      {student ? (
        <Sheet
          open={moreOpen}
          onClose={closeMore}
          label="More"
          className="inset-x-0 bottom-0"
        >
          <MoreSheetPanel onClose={closeMore} />
          {/* The tab bar stays in view above the dim layer, with More current. */}
          <StudentTabBar
            moreOpen
            onToggleMore={closeMore}
            onNavigate={closeMore}
          />
        </Sheet>
      ) : null}
    </div>
  );
}
