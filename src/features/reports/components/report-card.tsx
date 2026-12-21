"use client";

import type { ReactNode } from "react";
import { SheetEmpty, SheetHeader } from "@/components/shared/print-sheet";
import {
  PrintableCard,
  SHEET_PADDING,
  type SheetMedium,
} from "@/components/shared/printable-card";
import type { PdfOrientation } from "@/lib/pdf-download";
import { cn } from "@/lib/utils";

// A report's card (Due Fees 2.png): its title with Print Now and Pdf
// Download, then the sheet: the school's header, the title in capitals and
// its meta line (the filters, Total Records, Printed At), then the table
// and its summary, or "No Data Available". Every row is shown, on screen,
// on paper and in the PDF (on as many pages as it needs). The sheet is
// paper-white also in the dark theme, so its colours are fixed.

type ReportCardProps = {
  /** "Due Fees": the card's title, and the sheet's in capitals. */
  title: string;
  /** The meta line before Printed At: [label, value] pairs. */
  meta: readonly (readonly [label: string, value: string])[];
  fileName: string;
  orientation: PdfOrientation;
  /** When the page was made; renewed on print and download. */
  printedAt: string;
  /** No rows: "No Data Available" in place of the table and summary. */
  empty: boolean;
  /** The table and summary, drawn on each copy. */
  children: (medium: SheetMedium) => ReactNode;
};

export function ReportCard({
  title,
  meta,
  fileName,
  orientation,
  printedAt,
  empty,
  children,
}: ReportCardProps) {
  return (
    <PrintableCard
      title={title}
      downloadLabel="Pdf Download"
      fileName={fileName}
      orientation={orientation}
      printedAt={printedAt}
      sheet={({ printedAt: stamp, medium, ref }) => (
        <div
          ref={ref}
          className={cn("bg-white text-slate-900", SHEET_PADDING[medium])}
        >
          <SheetHeader title={title.toUpperCase()}>
            {meta.map(([label, value]) => (
              <Meta key={label} label={label}>
                {value}
              </Meta>
            ))}
            <Meta label="Printed At">{stamp}</Meta>
          </SheetHeader>
          <hr className="mt-4 border-slate-300" />
          {empty ? <SheetEmpty /> : children(medium)}
        </div>
      )}
    />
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

/**
 * The sheet's table: bordered, the header row shaded. On screen it scrolls
 * sideways below `minWidth`; on paper and in the PDF it fits the page.
 */
export function SheetTable({
  caption,
  medium,
  minWidth,
  children,
}: {
  caption: string;
  medium: SheetMedium;
  /** A Tailwind min-width class for the screen, e.g. "min-w-[720px]". */
  minWidth: string;
  children: ReactNode;
}) {
  const onScreen = medium === "screen";
  return (
    <div
      className={cn(
        "mt-5 rounded-lg border border-slate-200",
        onScreen ? "overflow-x-auto" : "overflow-hidden",
      )}
    >
      <table
        className={cn(
          "w-full border-collapse text-sm [&_tbody_tr:last-child>*]:border-b-0",
          onScreen && minWidth,
        )}
      >
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

/** A header cell of the sheet's table. */
export const SHEET_HEAD =
  "border-b border-l border-slate-200 bg-slate-50 px-4 py-3 text-left font-semibold whitespace-nowrap first:border-l-0 [print-color-adjust:exact]";
/** A body cell of the sheet's table. */
export const SHEET_CELL =
  "border-b border-l border-slate-200 px-4 py-3 align-middle first:border-l-0";

/** The summary under the table: one tile per total, the last one stressed. */
export function SummaryTiles({
  items,
}: {
  items: readonly (readonly [label: string, value: string])[];
}) {
  return (
    <dl
      aria-label="Summary"
      className="mt-4 grid grid-cols-1 gap-3 text-center sm:grid-cols-3 print:grid-cols-3 [print-color-adjust:exact]"
    >
      {items.map(([label, value], index) => (
        <div
          key={label}
          className={cn(
            "rounded-md border px-3 py-2",
            index === items.length - 1
              ? "border-sunrise-200 bg-sunrise-50 text-sunrise-800"
              : "border-slate-200 bg-slate-50 text-slate-700",
          )}
        >
          <dt className="text-xs">{label}</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
