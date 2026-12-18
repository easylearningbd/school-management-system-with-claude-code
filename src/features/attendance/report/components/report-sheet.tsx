import type { ReactNode, Ref } from "react";
import { SheetEmpty, SheetHeader } from "@/components/shared/print-sheet";
import { cn } from "@/lib/utils";
import { DayGrid } from "../../components/day-grid";
import {
  paperTone,
  StatusLabel,
  StatusLegend,
} from "../../components/status-marks";
import type { AttendanceStatus } from "../../rules";
import type { AttendanceReport } from "../queries";
import { type DetailsRow, noStudentWithRoll } from "../rules";

// The Daily Attendance Report as a sheet (Daily Attendance Report 2.png):
// the school's header, ATTENDANCE REPORT and its meta line, then the
// Details View (summary boxes and a row per student) or the Short View (the
// legend and a month's grid). The page shows it with a page of rows; print
// and the PDF draw every row. Paper-white also in the dark theme.

type ReportSheetProps = {
  report: AttendanceReport;
  /** "18 Dec 2026, 10:05 AM": renewed on print and download. */
  printedAt: string;
  /** The Details View's rows drawn: a page on screen, all on paper. */
  rows: readonly DetailsRow[];
  /** On screen the grid scrolls sideways; on paper it fits the page. */
  onScreen?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export function ReportSheet({
  report,
  printedAt,
  rows,
  onScreen = false,
  className,
  ref,
}: ReportSheetProps) {
  return (
    <div ref={ref} className={cn("bg-white text-slate-900", className)}>
      <SheetHeader title="ATTENDANCE REPORT">
        <Meta label="Class">{report.className}</Meta>
        <Meta label="Section">{report.sectionName}</Meta>
        <Meta label="Date/Period">{report.period}</Meta>
        <Meta label="Total Students">{report.total}</Meta>
        <Meta label="Printed At">{printedAt}</Meta>
      </SheetHeader>
      <hr className="mt-4 border-slate-300" />
      {report.view === "details" ? (
        <DetailsView report={report} rows={rows} onScreen={onScreen} />
      ) : (
        <ShortView report={report} onScreen={onScreen} />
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

/** The report's empty states: an unknown roll, or nothing at all. */
function Empty({ report }: { report: AttendanceReport }) {
  return report.missingRoll === null ? (
    <SheetEmpty />
  ) : (
    <SheetEmpty
      title={noStudentWithRoll(report.missingRoll, report.classSection)}
      message=""
    />
  );
}

const BOXES: readonly { label: string; status: AttendanceStatus }[] = [
  { label: "Present (P)", status: "PRESENT" },
  { label: "Late (L)", status: "LATE" },
  { label: "Absent (A)", status: "ABSENT" },
  { label: "Half Day (F)", status: "HALF_DAY" },
];

const HEAD =
  "border-y border-slate-200 px-4 py-3 text-left font-semibold whitespace-nowrap";
const CELL = "border-b border-slate-200 px-4 py-3 align-middle";

function DetailsView({
  report,
  rows,
  onScreen,
}: {
  report: AttendanceReport;
  rows: readonly DetailsRow[];
  onScreen: boolean;
}) {
  return (
    <>
      <dl
        aria-label="Summary"
        className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-5 print:grid-cols-5 [print-color-adjust:exact]"
      >
        <SummaryBox
          label="Total Students"
          tone="border-slate-200 bg-slate-100 text-slate-700"
        >
          {report.total}
        </SummaryBox>
        {BOXES.map((box) => (
          <SummaryBox
            key={box.status}
            label={box.label}
            tone={paperTone(box.status)}
          >
            {report.counts[box.status]}
          </SummaryBox>
        ))}
      </dl>
      <div className={cn("mt-4", onScreen && "relative overflow-x-auto")}>
        <table
          className={cn(
            "w-full border-collapse text-sm",
            onScreen && "min-w-[860px]",
          )}
        >
          <caption className="sr-only">
            Attendance of {report.classSection} on {report.period}
          </caption>
          <thead className="bg-slate-50 [print-color-adjust:exact]">
            <tr>
              <th scope="col" className={HEAD}>
                Student Name
              </th>
              <th scope="col" className={HEAD}>
                Roll No
              </th>
              <th scope="col" className={HEAD}>
                Admission No
              </th>
              <th scope="col" className={HEAD}>
                Class (Section)
              </th>
              <th scope="col" className={HEAD}>
                Attendance
              </th>
              <th scope="col" className={HEAD}>
                Date
              </th>
              <th scope="col" className={HEAD}>
                Note
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.studentId}>
                <th scope="row" className={cn(CELL, "text-left font-medium")}>
                  {row.name}
                </th>
                <td className={cn(CELL, "tabular-nums")}>
                  {row.rollNo ?? "—"}
                </td>
                <td className={cn(CELL, "whitespace-nowrap")}>
                  {row.admissionNo}
                </td>
                <td className={CELL}>{report.classSection}</td>
                <td className={CELL}>
                  <StatusLabel status={row.status} />
                </td>
                <td className={cn(CELL, "whitespace-nowrap")}>
                  {report.period}
                </td>
                <td className={cn(CELL, "break-words text-slate-600")}>
                  {row.note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {report.total === 0 ? <Empty report={report} /> : null}
    </>
  );
}

function SummaryBox({
  label,
  tone,
  children,
}: {
  label: string;
  tone: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rounded-md border px-3 py-2", tone)}>
      <dt className="text-xs">{label}</dt>
      <dd className="mt-1 text-base font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function ShortView({
  report,
  onScreen,
}: {
  report: AttendanceReport;
  onScreen: boolean;
}) {
  return (
    <>
      <div className="mt-4">
        <StatusLegend month={report.period} />
      </div>
      {report.total === 0 ? (
        <Empty report={report} />
      ) : (
        <div className="mt-4">
          <DayGrid
            caption={`Attendance of ${report.classSection} in ${report.period}`}
            dayCount={report.dayCount}
            rows={report.short.map((row) => ({
              key: row.studentId,
              student: { name: row.name, rollNo: row.rollNo },
              days: row.days,
              percent: row.percent,
            }))}
            showStudent
            showPercent
            onScreen={onScreen}
          />
        </div>
      )}
    </>
  );
}
