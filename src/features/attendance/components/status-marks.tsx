import { CalendarDays } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import {
  type AttendanceStatus,
  type AttendanceTone,
  LEGEND_STATUSES,
  STATUS_INFO,
} from "../rules";

// The statuses on the printable sheets (the report, S-10; Daily Attendance
// Report 2.png, Attendance 2.png): a letter in a coloured box (the grids
// and the legend) and a coloured label (Details View). The sheets are
// paper-white also in the dark theme, so the colours are fixed, not the
// theme's, and they print as shown.

const PAPER_TONE: Record<AttendanceTone, string> = {
  success: "border-emerald-300 bg-emerald-50 text-emerald-700",
  warning: "border-amber-300 bg-amber-50 text-amber-700",
  danger: "border-red-300 bg-red-50 text-red-700",
  info: "border-sky-300 bg-sky-50 text-sky-700",
  neutral: "border-slate-300 bg-slate-100 text-slate-600",
  primary: "border-orange-300 bg-orange-50 text-orange-700",
};

/** A status's fixed colours: a summary box, a letter, a label. */
export function paperTone(status: AttendanceStatus): string {
  return PAPER_TONE[STATUS_INFO[status].tone];
}

/** "P" in a green box; its label is read out. Small on a printed grid. */
export function StatusLetter({
  status,
  small = false,
}: {
  status: AttendanceStatus;
  small?: boolean;
}) {
  const info = STATUS_INFO[status];
  return (
    <span
      title={info.label}
      className={cn(
        "inline-flex items-center justify-center rounded border font-bold [print-color-adjust:exact]",
        small ? "h-5 min-w-5 px-0.5 text-[10px]" : "h-6 min-w-6 px-1 text-xs",
        paperTone(status),
      )}
    >
      <span aria-hidden="true">{info.letter}</span>
      <span className="sr-only">{info.label}</span>
    </span>
  );
}

/** "Present" in green, or "Not taken" when there is no record. */
export function StatusLabel({ status }: { status: AttendanceStatus | null }) {
  if (!status) return <span className="text-slate-500">Not taken</span>;
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [print-color-adjust:exact]",
        paperTone(status),
      )}
    >
      {STATUS_INFO[status].label}
    </span>
  );
}

/**
 * "Status: P Present · L Late · A Absent · F Half Day · H Holiday ·
 * LV Leave", and the month.
 */
export function StatusLegend({ month }: { month: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold">Status:</span>
        {LEGEND_STATUSES.map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <StatusLetter status={status} />
            <span aria-hidden="true">{STATUS_INFO[status].label}</span>
          </span>
        ))}
      </p>
      <p className="inline-flex items-center gap-2 text-slate-600">
        <Icon icon={CalendarDays} size={16} />
        {month}
      </p>
    </div>
  );
}
