"use client";

import { TablePagination } from "@/components/shared/table-pagination";
import { pageCount, type PerPage } from "@/lib/pagination";
import {
  PrintableCard,
  SHEET_PADDING,
} from "@/components/shared/printable-card";
import type { AttendanceReport as Report } from "../queries";
import { reportPdfName } from "../rules";
import { ReportSheet } from "./report-sheet";

// The report's "Attendance" card: Print Now, PDF Download and the sheet
// (PrintableCard). On screen the Details View shows 10 rows a page
// (?page=, ?perPage=); print and the PDF have every row.

type AttendanceReportProps = {
  report: Report;
  page: number;
  perPage: PerPage;
  /** When the page was made; renewed on print and download. */
  printedAt: string;
};

export function AttendanceReport({
  report,
  page,
  perPage,
  printedAt,
}: AttendanceReportProps) {
  const pages = pageCount(report.details.length, perPage);
  const current = Math.min(page, pages);
  const pageRows = report.details.slice(
    (current - 1) * perPage,
    current * perPage,
  );

  return (
    <PrintableCard
      title="Attendance"
      downloadLabel="PDF Download"
      fileName={reportPdfName(
        report.className,
        report.sectionName,
        report.periodKey,
      )}
      printedAt={printedAt}
      sheet={({ printedAt: stamp, medium, ref }) => (
        <ReportSheet
          ref={ref}
          report={report}
          printedAt={stamp}
          rows={medium === "screen" ? pageRows : report.details}
          onScreen={medium === "screen"}
          className={SHEET_PADDING[medium]}
        />
      )}
      footer={
        report.view === "details" ? (
          <TablePagination page={current} perPage={perPage} pageCount={pages} />
        ) : null
      }
    />
  );
}
