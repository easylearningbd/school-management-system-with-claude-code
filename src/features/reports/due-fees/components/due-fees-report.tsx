"use client";

import { cn } from "@/lib/utils";
import {
  ReportCard,
  SHEET_CELL,
  SHEET_HEAD,
  SheetTable,
  SummaryTiles,
} from "../../components/report-card";
import type { DueFeesView } from "../queries";

// The "Due Fees" card (Due Fees 2.png): Print Now, Pdf Download and the
// sheet, DUE FEES with Class, Fees Type, Total Records and Printed At, then
// #, Name, Admission No, Class (Section), Fees Type and Amount ($): the
// Payable, with today's fine in a red "+ 5.00". Under it the summary:
// Total Amount, Total Fine, Grand Total Due. The PDF is A4 portrait.

type DueFeesReportProps = {
  report: DueFeesView;
  /** The meta line's Class ("One (B)", "One", "All") and Fees Type. */
  meta: { classSection: string; feesType: string };
  fileName: string;
  printedAt: string;
};

export function DueFeesReport({
  report,
  meta,
  fileName,
  printedAt,
}: DueFeesReportProps) {
  return (
    <ReportCard
      title="Due Fees"
      meta={[
        ["Class", meta.classSection],
        ["Fees Type", meta.feesType],
        ["Total Records", String(report.rows.length)],
      ]}
      fileName={fileName}
      orientation="portrait"
      printedAt={printedAt}
      empty={report.rows.length === 0}
    >
      {(medium) => (
        <>
          <SheetTable caption="Due fees" medium={medium} minWidth="min-w-180">
            <thead>
              <tr>
                <th scope="col" className={cn(SHEET_HEAD, "w-14 text-center")}>
                  #
                </th>
                <th scope="col" className={SHEET_HEAD}>
                  Name
                </th>
                <th scope="col" className={SHEET_HEAD}>
                  Admission No
                </th>
                <th scope="col" className={SHEET_HEAD}>
                  Class (Section)
                </th>
                <th scope="col" className={SHEET_HEAD}>
                  Fees Type
                </th>
                <th scope="col" className={cn(SHEET_HEAD, "text-right")}>
                  Amount ($)
                </th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, index) => (
                <tr key={row.id}>
                  <td
                    className={cn(
                      SHEET_CELL,
                      "text-center text-slate-600 tabular-nums",
                    )}
                  >
                    {index + 1}
                  </td>
                  <th
                    scope="row"
                    className={cn(
                      SHEET_CELL,
                      "text-left font-semibold wrap-break-word",
                    )}
                  >
                    {row.name}
                  </th>
                  <td className={cn(SHEET_CELL, "text-slate-600")}>
                    {row.admissionNo}
                  </td>
                  <td className={SHEET_CELL}>{row.classSection}</td>
                  <td className={cn(SHEET_CELL, "wrap-break-word")}>
                    {row.feesType}
                  </td>
                  <td
                    className={cn(
                      SHEET_CELL,
                      "text-right whitespace-nowrap tabular-nums",
                    )}
                  >
                    <span className="font-semibold">{row.amount}</span>
                    {row.fine ? (
                      <>
                        {" "}
                        <FineBadge fine={row.fine} />
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </SheetTable>
          <SummaryTiles
            items={[
              ["Total Amount ($)", report.totals.amount],
              ["Total Fine ($)", report.totals.fine],
              ["Grand Total Due ($)", report.totals.due],
            ]}
          />
        </>
      )}
    </ReportCard>
  );
}

/** Today's fine beside the amount, as the design's red "+ 5.00". */
function FineBadge({ fine }: { fine: string }) {
  return (
    <span
      title="Fine"
      className="ml-1 inline-block rounded bg-danger px-1.5 py-0.5 text-xs font-semibold text-destructive-foreground [print-color-adjust:exact]"
    >
      + {fine}
    </span>
  );
}
