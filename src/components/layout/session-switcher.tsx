"use client";

import { CalendarDays, Check, ChevronDown } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
} from "react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { selectWorkingSession } from "@/features/academic-session/actions";
import {
  SESSION_MESSAGES,
  sessionTag,
  type SessionBar,
  type SessionOption,
} from "@/features/academic-session/rules";
import { cn } from "@/lib/utils";

// The admin's session switcher: admin-shell-navigation-and-menus.html
// ("Top bar · session switcher open"). The design's "Manage academic
// sessions" link is left out: there is no such screen yet (OQ-26).
// Keyboard behaviour follows the WAI-ARIA listbox pattern.

const OPTION =
  "flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm font-medium tabular-nums outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";

/** "2026", or a dash while no session exists. */
function yearOf(bar: SessionBar): string {
  return bar.working?.name ?? "—";
}

/** Admin top bar (and phone page header): opens the session list. */
export function SessionSwitcher({
  bar,
  className,
}: {
  bar: SessionBar;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [switching, startSwitch] = useTransition();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const year = yearOf(bar);

  const options = () =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [],
    );

  useEffect(() => {
    if (!open) return;
    // Start on the working session, as a native select would.
    const all = options();
    (
      all.find((o) => o.getAttribute("aria-selected") === "true") ?? all[0]
    )?.focus();

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        listRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      )
        return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close({ restoreFocus }: { restoreFocus: boolean }) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function choose(option: SessionOption) {
    close({ restoreFocus: true });
    if (option.id === bar.working?.id) return;
    startSwitch(async () => {
      try {
        const result = await selectWorkingSession(option.id);
        if (!result.ok) toast.error(result.error);
      } catch {
        // The request itself failed (offline, server down).
        toast.error(SESSION_MESSAGES.switchFailed);
      }
    });
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = options();
    const index = all.findIndex((o) => o === document.activeElement);
    const move = (to: number) => {
      event.preventDefault();
      all[Math.min(Math.max(to, 0), all.length - 1)]?.focus();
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
        return close({ restoreFocus: true });
      case "Tab":
        return close({ restoreFocus: false });
    }
  }

  return (
    <div className={cn("relative flex-none", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Academic session, ${year}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-busy={switching || undefined}
        disabled={bar.options.length === 0}
        // Not disabled while switching: that would drop the focus.
        onClick={() => {
          if (switching) return;
          if (open) close({ restoreFocus: false });
          else setOpen(true);
        }}
        onKeyDown={(event) => {
          if (switching) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 text-sm whitespace-nowrap transition-colors duration-150 ease-out hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none",
          open ? "border-primary" : "border-border",
        )}
      >
        <Icon icon={CalendarDays} size={16} className="text-muted-foreground" />
        <span className="text-muted-foreground">Session</span>
        <span className="font-semibold text-heading tabular-nums">{year}</span>
        <Icon icon={ChevronDown} size={16} className="text-muted-foreground" />
      </button>

      {open ? (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Academic session"
          onKeyDown={onListKeyDown}
          className="absolute top-full left-0 z-50 mt-2 w-62 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground">
            Switch academic session
          </p>
          {bar.options.map((option) => {
            const selected = option.id === bar.working?.id;
            const tag = sessionTag(bar.options, option);
            return (
              <div
                key={option.id}
                role="option"
                aria-selected={selected}
                tabIndex={-1}
                onClick={() => choose(option)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    choose(option);
                  }
                }}
                className={cn(
                  OPTION,
                  selected
                    ? "bg-primary-soft text-link"
                    : "text-popover-foreground hover:bg-accent focus:bg-accent",
                )}
              >
                <span className="flex w-4 flex-none justify-center">
                  {selected ? <Icon icon={Check} size={16} /> : null}
                </span>
                <span className="flex-1">Session {option.name}</span>
                {tag ? (
                  <Badge
                    dot={false}
                    tone={tag === "Current" ? "success" : "info"}
                  >
                    {tag}
                  </Badge>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** Teacher top bar: the current session, read-only (teachers cannot switch). */
export function SessionChip({
  bar,
  className,
}: {
  bar: SessionBar;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-9 flex-none items-center gap-2 rounded-lg bg-muted px-3 text-sm whitespace-nowrap",
        className,
      )}
    >
      <Icon icon={CalendarDays} size={16} className="text-foreground" />
      <span className="text-foreground">
        <span className="sr-only">Current academic </span>Session
      </span>
      <span className="font-semibold text-heading tabular-nums">
        {yearOf(bar)}
      </span>
    </span>
  );
}
