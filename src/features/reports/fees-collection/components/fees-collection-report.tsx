"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import {
  ReportCard,
  SHEET_CELL,
  SHEET_HEAD,
  SheetTable,
  SummaryTiles,
} from "../../components/report-card";
import type { FeesCollectionView } from "../queries";

// The "Fees Collection" card: Print Now, Pdf Download and the sheet, FEES
// COLLECTION with Class, Date, Total Records and Printed At, then one row
// per payment: #, Payment Date, Name, Admission No, Class (Section), Fees
// Type, Payment Method, Reference No ("—" for cash), Amount ($) (Amount −
// Discount + Tax), Fine ($) and Total ($), as saved on the payment. Under
// it the summary (Total Amount, Total Fine, Grand Total Collected) and the
// "By payment method" table. The PDF is A4 landscape.

type FeesCollectionReportProps = {
  report: FeesCollectionView;
  /** The meta line's Class and Date. */
  meta: { classSection: string; dates: string };
  fileName: string;
  printedAt: string;
};

// Eleven columns on a landscape page: a little less padding, and headers
// that may wrap.
const HEAD = cn(SHEET_HEAD, "px-3 whitespace-normal");
const CELL = cn(SHEET_CELL, "px-3");
const MONEY = cn(CELL, "text-right whitespace-nowrap tabular-nums");

export function FeesCollectionReport({
  report,
  meta,
  fileName,
  printedAt,
}: FeesCollectionReportProps) {
  return (
    <ReportCard
      title="Fees Collection"
      meta={[
        ["Class", meta.classSection],
        ["Date", meta.dates],
        ["Total Records", String(report.rows.length)],
      ]}
      fileName={fileName}
      orientation="landscape"
      printedAt={printedAt}
      empty={report.rows.length === 0}
    >
      {(medium) => (
        <>
          <SheetTable
            caption="Fees collection"
            medium={medium}
            minWidth="min-w-275"
          >
            <thead>
              <tr>
                <th scope="col" className={cn(HEAD, "w-12 text-center")}>
                  #
                </th>
                <th scope="col" className={HEAD}>
                  Payment Date
                </th>
                <th scope="col" className={HEAD}>
                  Name
                </th>
                <th scope="col" className={HEAD}>
                  Admission No
                </th>
                <th scope="col" className={HEAD}>
                  Class (Section)
                </th>
                <th scope="col" className={HEAD}>
                  Fees Type
                </th>
                <th scope="col" className={HEAD}>
                  Payment Method
                </th>
                <th scope="col" className={HEAD}>
                  Reference No
                </th>
                <th scope="col" className={cn(HEAD, "text-right")}>
                  Amount ($)
                </th>
                <th scope="col" className={cn(HEAD, "text-right")}>
                  Fine ($)
                </th>
                <th scope="col" className={cn(HEAD, "text-right")}>
                  Total ($)
                </th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, index) => (
                <tr key={row.id}>
                  <td
                    className={cn(
                      CELL,
                      "text-center text-slate-600 tabular-nums",
                    )}
                  >
                    {index + 1}
                  </td>
                  <td className={cn(CELL, "whitespace-nowrap")}>
                    {row.paymentDate}
                  </td>
                  <th
                    scope="row"
                    className={cn(
                      CELL,
                      "text-left font-semibold wrap-break-word",
                    )}
                  >
                    {row.name}
                  </th>
                  <td className={cn(CELL, "text-slate-600 break-all")}>
                    {row.admissionNo}
                  </td>
                  <td className={cn(CELL, "wrap-break-word")}>
                    {row.classSection}
                  </td>
                  <td className={cn(CELL, "wrap-break-word")}>
                    {row.feesType}
                  </td>
                  <td className={CELL}>{row.method}</td>
                  <td className={cn(CELL, "break-all text-slate-600")}>
                    {row.reference}
                  </td>
                  <td className={MONEY}>{row.amount}</td>
                  <td className={MONEY}>{row.fine}</td>
                  <td className={cn(MONEY, "font-semibold")}>{row.total}</td>
                </tr>
              ))}
            </tbody>
          </SheetTable>
          <SummaryTiles
            items={[
              ["Total Amount ($)", report.totals.amount],
              ["Total Fine ($)", report.totals.fine],
              ["Grand Total Collected ($)", report.totals.total],
            ]}
          />
          <MethodTable byMethod={report.byMethod} />
        </>
      )}
    </ReportCard>
  );
}

/** "By payment method": each method's count and total, 0 / 0.00 for none. */
function MethodTable({
  byMethod,
}: {
  byMethod: FeesCollectionView["byMethod"];
}) {
  // The sheet is drawn more than once (screen, print, PDF): an id each.
  const headingId = useId();
  return (
    <div className="mt-5 max-w-md">
      <h3 id={headingId} className="mb-2 text-sm font-semibold">
        By payment method
      </h3>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table
          aria-labelledby={headingId}
          className="w-full border-collapse text-sm [&_tbody_tr:last-child>*]:border-b-0"
        >
          <thead>
            <tr>
              <th scope="col" className={SHEET_HEAD}>
                Payment Method
              </th>
              <th scope="col" className={cn(SHEET_HEAD, "text-right")}>
                Count
              </th>
              <th scope="col" className={cn(SHEET_HEAD, "text-right")}>
                Total ($)
              </th>
            </tr>
          </thead>
          <tbody>
            {byMethod.map((line) => (
              <tr key={line.method}>
                <th
                  scope="row"
                  className={cn(SHEET_CELL, "text-left font-normal")}
                >
                  {line.method}
                </th>
                <td className={cn(SHEET_CELL, "text-right tabular-nums")}>
                  {line.count}
                </td>
                <td className={cn(SHEET_CELL, "text-right tabular-nums")}>
                  {line.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
