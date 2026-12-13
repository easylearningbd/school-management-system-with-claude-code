/** A 44px calendar tile: day of the month over a short weekday ("13", "SUN"). */
export function DateTile({ day, weekday }: { day: string; weekday: string }) {
  return (
    <div className="flex size-11 flex-none flex-col items-center justify-center rounded-lg border border-border bg-card">
      <span className="font-display text-lg font-semibold tracking-[-0.01em] text-heading tabular-nums">
        {day}
      </span>
      <span className="text-[11px]/4 font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {weekday}
      </span>
    </div>
  );
}
