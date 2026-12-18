import type { ReactNode, Ref } from "react";
import { SheetEmpty, SheetHeader } from "@/components/shared/print-sheet";
import { cn } from "@/lib/utils";
import { DayGrid } from "../../components/day-grid";
import { StatusLabel, StatusLegend } from "../../components/status-marks";
import type { StudentAttendance, StudentAttendanceRow } from "../queries";

// S-10's sheet (Student Dashboard/Attendance 2.png): the school's header,
// ATTENDANCE REPORT with the student, class, period and print time, then
// the Short View (the legend, the month, one row of days) or the Details
// View (a row per record, newest first). Paper-white also in the dark
// theme.

type StudentSheetProps = {
  attendance: StudentAttendance;
  printedAt: string;
  /** The Details View's rows drawn: a page on screen, all on paper. */
  rows: readonly StudentAttendanceRow[];
  onScreen?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export function StudentSheet({
  attendance,
  printedAt,
  rows,
  onScreen = false,
  className,
  ref,
}: StudentSheetProps) {
  return (
    <div ref={ref} className={cn("bg-white text-slate-900", className)}>
      <SheetHeader title="ATTENDANCE REPORT">
        <Meta label="Student Name">{attendance.name}</Meta>
        <Meta label="Class">{attendance.classSection}</Meta>
        <Meta label="Date/Period">{attendance.period}</Meta>
        <Meta label="Printed At">{printedAt}</Meta>
      </SheetHeader>
      <hr className="mt-4 border-slate-300" />
      {attendance.view === "short" ? (
        <>
          <div className="mt-4">
            <StatusLegend month={attendance.period} />
          </div>
          <div className="mt-4">
            <DayGrid
              caption={`Attendance of ${attendance.name} in ${attendance.period}`}
              dayCount={attendance.dayCount}
              rows={[{ key: 0, days: attendance.days }]}
              onScreen={onScreen}
            />
          </div>
        </>
      ) : (
        <DetailsTable attendance={attendance} rows={rows} />
      )}
    </div>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span>
      <span className="font-semibold">{label}:</span>{" "}
      <span className="text-slate-600">{children}</span>
    </span>
  );
}

const HEAD =
  "border-y border-slate-200 px-4 py-3 text-left font-semibold whitespace-nowrap";
const CELL = "border-b border-slate-200 px-4 py-3 align-middle";

function DetailsTable({
  attendance,
  rows,
}: {
  attendance: StudentAttendance;
  rows: readonly StudentAttendanceRow[];
}) {
  return (
    <>
      <table className="mt-4 w-full border-collapse text-sm">
        <caption className="sr-only">
          Attendance of {attendance.name} in {attendance.period}
        </caption>
        <thead className="bg-slate-50 [print-color-adjust:exact]">
          <tr>
            <th scope="col" className={HEAD}>
              Date
            </th>
            <th scope="col" className={HEAD}>
              Attendance
            </th>
            <th scope="col" className={HEAD}>
              Note
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.date}>
              <th
                scope="row"
                className={cn(CELL, "text-left font-medium whitespace-nowrap")}
              >
                {row.dateText}
              </th>
              <td className={CELL}>
                <StatusLabel status={row.status} />
              </td>
              <td className={cn(CELL, "break-words text-slate-600")}>
                {row.note}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {attendance.rows.length === 0 ? <SheetEmpty /> : null}
    </>
  );
}
