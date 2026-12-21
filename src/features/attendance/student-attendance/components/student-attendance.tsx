"use client";

import { TablePagination } from "@/components/shared/table-pagination";
import { pageCount, type PerPage } from "@/lib/pagination";
import {
  PrintableCard,
  SHEET_PADDING,
} from "@/components/shared/printable-card";
import type { StudentAttendance as Attendance } from "../queries";
import { studentAttendancePdfName } from "../rules";
import { StudentSheet } from "./student-sheet";

// S-10's "Attendance" card: Print Now, Pdf Download and the sheet
// (PrintableCard). On screen the Details View shows 10 rows a page
// (?page=, ?perPage=); print and the PDF have every row.

type StudentAttendanceProps = {
  attendance: Attendance;
  page: number;
  perPage: PerPage;
  printedAt: string;
};

export function StudentAttendance({
  attendance,
  page,
  perPage,
  printedAt,
}: StudentAttendanceProps) {
  const pages = pageCount(attendance.rows.length, perPage);
  const current = Math.min(page, pages);
  const pageRows = attendance.rows.slice(
    (current - 1) * perPage,
    current * perPage,
  );

  return (
    <PrintableCard
      title="Attendance"
      downloadLabel="Pdf Download"
      fileName={studentAttendancePdfName(
        attendance.admissionNo,
        attendance.month,
      )}
      printedAt={printedAt}
      sheet={({ printedAt: stamp, medium, ref }) => (
        <StudentSheet
          ref={ref}
          attendance={attendance}
          printedAt={stamp}
          rows={medium === "screen" ? pageRows : attendance.rows}
          onScreen={medium === "screen"}
          className={SHEET_PADDING[medium]}
        />
      )}
      footer={
        attendance.view === "details" ? (
          <TablePagination page={current} perPage={perPage} pageCount={pages} />
        ) : null
      }
    />
  );
}
