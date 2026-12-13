import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A day's periods on a vertical rail (teacher and student dashboards).

export type PeriodState = "done" | "pending" | "now" | "upcoming";

export type TimelineEntry =
  | {
      kind: "period";
      start: string;
      end: string;
      title: string;
      meta: string;
      state: PeriodState;
      /** Badges and actions under the meta line. */
      extra?: ReactNode;
    }
  | { kind: "break"; at: string; label: string };

const DOT: Record<PeriodState, string> = {
  done: "left-1 top-4 size-3 bg-muted-foreground shadow-[0_0_0_3px_var(--card)]",
  pending: "left-1 top-4 size-3 bg-warning shadow-[0_0_0_3px_var(--card)]",
  now: "left-[3px] top-[15px] size-3.5 bg-primary shadow-[0_0_0_4px_var(--primary-soft)]",
  upcoming: "left-1 top-4 size-3 border-2 border-muted-foreground bg-card",
};

function Rail({
  first,
  last,
  dot,
}: {
  first: boolean;
  last: boolean;
  dot: string;
}) {
  return (
    <div className="relative w-5 flex-none">
      {first ? null : (
        <span
          aria-hidden="true"
          className="absolute top-0 left-[9px] h-[22px] w-0.5 bg-border"
        />
      )}
      {last ? null : (
        <span
          aria-hidden="true"
          className="absolute top-[22px] bottom-0 left-[9px] w-0.5 bg-border"
        />
      )}
      <span aria-hidden="true" className={cn("absolute rounded-full", dot)} />
    </div>
  );
}

type DayTimelineProps = {
  entries: readonly TimelineEntry[];
  compact?: boolean;
};

export function DayTimeline({ entries, compact = false }: DayTimelineProps) {
  const timeColumn = cn("flex-none", compact ? "w-12" : "w-14");
  return (
    <div className={cn("flex-1 pt-4 pb-2", compact ? "px-4" : "px-6")}>
      <ol>
        {entries.map((entry, index) => {
          const first = index === 0;
          const last = index === entries.length - 1;
          if (entry.kind === "break") {
            return (
              // The design sets this row's line boxes at the browser's
              // "normal" line height, not the page's 1.5.
              <li
                key={`break-${entry.at}`}
                className="flex items-stretch gap-2 leading-[normal]"
              >
                <div className={cn(timeColumn, "pt-2")}>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {entry.at}
                  </span>
                </div>
                <Rail
                  first={first}
                  last={last}
                  dot="top-3.5 left-1.5 size-2 bg-border"
                />
                <div className="min-w-0 flex-1 pt-2 pb-4">
                  <span className="text-xs text-muted-foreground">
                    {entry.label}
                  </span>
                </div>
              </li>
            );
          }
          const now = entry.state === "now";
          return (
            <li key={entry.start} className="flex items-stretch gap-2">
              <div className={cn(timeColumn, "flex flex-col pt-3")}>
                <span className="text-sm font-semibold text-heading tabular-nums">
                  {entry.start}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {entry.end}
                </span>
              </div>
              <Rail first={first} last={last} dot={DOT[entry.state]} />
              <div className="min-w-0 flex-1 pb-2">
                <div
                  className={cn(
                    "rounded-lg border px-[15px] py-[11px]",
                    now
                      ? "border-primary-soft bg-primary-soft"
                      : "border-border bg-card",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-heading">
                      {entry.title}
                    </span>
                    {now ? (
                      <span className="inline-flex h-5 items-center rounded-full bg-primary px-2 text-xs font-medium text-primary-foreground">
                        Now
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 text-xs",
                      now ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {entry.meta}
                  </p>
                  {entry.extra ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2">
                      {entry.extra}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The line under a timeline, e.g. "6 periods today · school ends at 13:10". */
export function TimelineFooter({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn("border-t border-border", compact ? "p-4" : "px-6 py-4")}
    >
      <p className="text-xs text-muted-foreground">{children}</p>
    </div>
  );
}
