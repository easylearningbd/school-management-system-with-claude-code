import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "../rules";
import { StatusLetter } from "./status-marks";

// A month as a grid of days 1…N (the report's Short View, S-10's Short
// View; Attendance 2.png): a coloured letter where there is a record, "–"
// where there is none. The report adds a student column, kept in sight
// while the days scroll sideways on screen, and a "%" column.

export type DayGridRow = {
  key: number;
  /** The student column; S-10 has none (one student). */
  student?: { name: string; rollNo: number | null };
  days: (AttendanceStatus | null)[];
  /** The "%" column; S-10 has none. */
  percent?: string;
};

type DayGridProps = {
  caption: string;
  dayCount: number;
  rows: readonly DayGridRow[];
  showStudent?: boolean;
  showPercent?: boolean;
  /**
   * On screen: roomy cells, and the student column stays put while the
   * days scroll sideways. On paper (print, PDF): a month across the page.
   */
  onScreen?: boolean;
};

export function DayGrid({
  caption,
  dayCount,
  rows,
  showStudent = false,
  showPercent = false,
  onScreen = false,
}: DayGridProps) {
  const days = Array.from({ length: dayCount }, (_, index) => index + 1);
  const cell = cn(
    "border border-slate-200 text-center",
    onScreen ? "px-1 py-2" : "px-0.5 py-1.5 text-xs",
  );
  const stickyCell = onScreen ? "sticky left-0 z-10" : "";
  return (
    // relative: the cells' screen-reader text is placed inside the
    // scrolling box, so the box clips it and the page doesn't widen.
    <div className={onScreen ? "relative overflow-x-auto" : undefined}>
      <table className="w-full border-collapse text-sm [print-color-adjust:exact]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-slate-50">
            {showStudent ? (
              <th
                scope="col"
                className={cn(
                  cell,
                  stickyCell,
                  onScreen ? "min-w-44" : "w-36",
                  "bg-slate-50 px-3 text-left font-semibold",
                )}
              >
                Student
              </th>
            ) : null}
            {days.map((day) => (
              <th
                key={day}
                scope="col"
                className={cn(
                  cell,
                  onScreen && "min-w-9",
                  "font-semibold tabular-nums",
                )}
              >
                {day}
              </th>
            ))}
            {showPercent ? (
              <th
                scope="col"
                className={cn(
                  cell,
                  onScreen ? "min-w-16" : "w-14",
                  "font-semibold",
                )}
              >
                %
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {showStudent && row.student ? (
                <th
                  scope="row"
                  className={cn(
                    cell,
                    stickyCell,
                    "bg-white px-3 text-left font-normal",
                  )}
                >
                  <span className="block font-medium whitespace-nowrap">
                    {row.student.name}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Roll {row.student.rollNo ?? "—"}
                  </span>
                </th>
              ) : null}
              {row.days.map((status, index) => (
                <td key={index} className={cell}>
                  {status ? (
                    <StatusLetter status={status} small={!onScreen} />
                  ) : (
                    <span className="text-slate-400">
                      <span aria-hidden="true">–</span>
                      <span className="sr-only">No record</span>
                    </span>
                  )}
                </td>
              ))}
              {showPercent ? (
                <td
                  className={cn(
                    cell,
                    "px-2 font-semibold whitespace-nowrap tabular-nums",
                  )}
                >
                  {row.percent}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
