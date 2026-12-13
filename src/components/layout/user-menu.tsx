"use client";

import { ChevronDown, KeyRound, LogOut, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { ShellUser } from "@/components/layout/dashboard-shell";
import { InitialsAvatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { signOut } from "@/features/auth/actions";
import { ROLE_LABEL, type Role } from "@/features/auth/rules";
import { PASSWORD_PATH, PROFILE_PATH } from "@/features/profile/rules";
import { cn } from "@/lib/utils";

// Account menu: docs/design/screens/admin-shell-navigation-and-menus.html
// ("Top bar · user menu open"). Keyboard behaviour follows the WAI-ARIA menu
// button pattern.

const ITEM =
  "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm outline-none focus:bg-accent";
const LINK_ITEM = "cursor-pointer text-popover-foreground hover:bg-accent";

export function UserMenu({ user, role }: { user: ShellUser; role: Role }) {
  const roleLabel = ROLE_LABEL[role];
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  // Which item to focus when the menu opens: first, or last (ArrowUp).
  const focusOnOpen = useRef<"first" | "last">("first");

  const items = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );

  useEffect(() => {
    if (!open) return;
    const all = items();
    (focusOnOpen.current === "last" ? all[all.length - 1] : all[0])?.focus();

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        menuRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      )
        return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function openMenu(focus: "first" | "last") {
    focusOnOpen.current = focus;
    setOpen(true);
  }

  function closeMenu({ restoreFocus }: { restoreFocus: boolean }) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openMenu(event.key === "ArrowUp" ? "last" : "first");
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = items();
    const index = all.findIndex((item) => item === document.activeElement);
    const move = (to: number) => {
      event.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    };
    switch (event.key) {
      case "ArrowDown":
        return move(index + 1);
      case "ArrowUp":
        return move(index - 1);
      case "Home":
        return move(0);
      case "End":
        return move(all.length - 1);
      case "Escape":
        event.preventDefault();
        return closeMenu({ restoreFocus: true });
      case "Tab":
        // Let focus move on to the next control, and close behind it.
        return closeMenu({ restoreFocus: false });
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Account menu, ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() =>
          open ? closeMenu({ restoreFocus: false }) : openMenu("first")
        }
        onKeyDown={onButtonKeyDown}
        className={cn(
          "inline-flex flex-none cursor-pointer items-center justify-center rounded-full border border-transparent transition-colors duration-150 ease-out motion-reduce:transition-none",
          "size-10 border-0 xl:h-11 xl:w-auto xl:gap-2 xl:border xl:p-1 xl:pr-2",
          open && "xl:border-border xl:bg-muted",
        )}
      >
        <InitialsAvatar initials={user.initials} />
        <span className="hidden text-sm font-medium whitespace-nowrap text-heading xl:inline">
          {user.name}
        </span>
        <Chip className="hidden xl:inline-flex">{roleLabel}</Chip>
        <Icon
          icon={ChevronDown}
          size={16}
          className="hidden text-muted-foreground xl:block"
        />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKeyDown}
          className="absolute top-[72px] right-3 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-popover p-1 shadow-lg md:right-4 xl:right-6"
        >
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <InitialsAvatar initials={user.initials} size="lg" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-heading">
                  {user.name}
                </span>
                <Chip>{roleLabel}</Chip>
              </div>
              <span className="truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            </div>
          </div>
          <div aria-hidden="true" className="-mx-1 mb-1 h-px bg-border" />
          <Link
            href={PROFILE_PATH[role]}
            role="menuitem"
            tabIndex={-1}
            onClick={() => closeMenu({ restoreFocus: false })}
            className={cn(ITEM, LINK_ITEM)}
          >
            <Icon icon={User} size={16} />
            My Profile
          </Link>
          <Link
            href={PASSWORD_PATH[role]}
            role="menuitem"
            tabIndex={-1}
            onClick={() => closeMenu({ restoreFocus: false })}
            className={cn(ITEM, LINK_ITEM)}
          >
            <Icon icon={KeyRound} size={16} />
            Change password
          </Link>
          <div aria-hidden="true" className="-mx-1 my-1 h-px bg-border" />
          <form action={signOut}>
            <button
              type="submit"
              role="menuitem"
              tabIndex={-1}
              className={cn(
                ITEM,
                "cursor-pointer text-danger-text hover:bg-accent",
              )}
            >
              <Icon icon={LogOut} size={16} />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
