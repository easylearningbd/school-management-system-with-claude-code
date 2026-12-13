import { CalendarDays, ChevronDown } from "lucide-react";
import { UNAVAILABLE_TITLE } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

// TODO(phase 2, academic sessions): read the working session (PRD §6
// academic_session) and let admins switch it. Until then the year is fixed and
// the admin's switcher is shown as in the design but disabled.
export const CURRENT_SESSION_YEAR = "2026";

/** Admin top bar (and phone page header): opens the session list. */
export function SessionSwitcher({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Academic session, ${CURRENT_SESSION_YEAR}`}
      disabled
      title={UNAVAILABLE_TITLE}
      className={cn(
        "inline-flex h-9 flex-none cursor-not-allowed items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm whitespace-nowrap",
        className,
      )}
    >
      <Icon icon={CalendarDays} size={16} className="text-muted-foreground" />
      <span className="text-muted-foreground">Session</span>
      <span className="font-semibold text-heading tabular-nums">
        {CURRENT_SESSION_YEAR}
      </span>
      <Icon icon={ChevronDown} size={16} className="text-muted-foreground" />
    </button>
  );
}

/** Teacher top bar: the current session, read-only (teachers cannot switch). */
export function SessionChip({ className }: { className?: string }) {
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
        {CURRENT_SESSION_YEAR}
      </span>
    </span>
  );
}
