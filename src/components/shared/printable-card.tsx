"use client";

import { Download, Printer } from "lucide-react";
import { type ReactNode, type Ref, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Card, CardHeader } from "@/components/shared/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { formatDateTime } from "@/lib/format";
import { downloadSheetPdf, type PdfOrientation } from "@/lib/pdf-download";

// A report's card with a printable sheet (Daily Attendance Report 2.png,
// Attendance 2.png, Due Fees 2.png): its title, Print Now and the PDF
// button, then the sheet. The screen may show the sheet with a page of rows.
// Print Now prints a copy with every row, alone on an A4 page (the page's
// print styles set its size and hide the rest). The PDF button draws that
// copy off-screen, about an A4 page wide, on as many pages as it needs
// (downloadSheetPdf, fit "width"). Both renew the sheet's Printed At first.

/** Where a copy of the sheet is drawn. */
export type SheetMedium = "screen" | "print" | "pdf";

export type SheetProps = {
  printedAt: string;
  medium: SheetMedium;
  /** The PDF's copy: the element that is drawn. */
  ref?: Ref<HTMLDivElement>;
};

type PrintableCardProps = {
  /** The card's title: "Attendance", "Due Fees". */
  title: string;
  /** "PDF Download" (the report) or "Pdf Download" (Attendance 2.png). */
  downloadLabel: string;
  fileName: string;
  /** The PDF's pages: landscape (default) or portrait. */
  orientation?: PdfOrientation;
  /** When the page was made: "19 Dec 2026, 10:05 AM". */
  printedAt: string;
  /** A copy of the sheet: a page of rows on screen, every row on paper. */
  sheet: (props: SheetProps) => ReactNode;
  /** Under the screen's sheet: its pagination. */
  footer?: ReactNode;
};

const PDF_FAILED = "We couldn't make the PDF. Please try again.";

/** An A4 page's width at 96 dpi: the PDF's copy is laid out this wide. */
const PDF_WIDTH: Record<PdfOrientation, string> = {
  landscape: "w-[1123px]",
  portrait: "w-[794px]",
};

export function PrintableCard({
  title,
  downloadLabel,
  fileName,
  orientation = "landscape",
  printedAt,
  sheet,
  footer,
}: PrintableCardProps) {
  const pdfRef = useRef<HTMLDivElement>(null);
  const [stamp, setStamp] = useState(printedAt);
  const [making, setMaking] = useState(false);

  function print(): void {
    flushSync(() => setStamp(formatDateTime(new Date())));
    window.print();
  }

  async function download(): Promise<void> {
    try {
      // The full copy is laid out off-screen (not display:none) to be drawn.
      flushSync(() => {
        setStamp(formatDateTime(new Date()));
        setMaking(true);
      });
      const node = pdfRef.current;
      if (!node) throw new Error("The sheet did not render");
      await downloadSheetPdf(node, fileName, orientation, { fit: "width" });
    } catch {
      toast.error(PDF_FAILED);
    } finally {
      setMaking(false);
    }
  }

  return (
    <>
      <Card className="print:hidden">
        <CardHeader
          title={title}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="lg"
                icon={<Icon icon={Printer} size={16} />}
                onClick={print}
              >
                Print Now
              </Button>
              <Button
                size="lg"
                icon={<Icon icon={Download} size={16} />}
                loading={making}
                loadingText="Preparing…"
                onClick={() => void download()}
              >
                {downloadLabel}
              </Button>
            </div>
          }
        />
        {sheet({ printedAt: stamp, medium: "screen" })}
        {footer}
      </Card>
      <div className="hidden print:block">
        {sheet({ printedAt: stamp, medium: "print" })}
      </div>
      {making
        ? createPortal(
            <div
              aria-hidden="true"
              inert
              className={`pointer-events-none fixed top-0 left-[-10000px] ${PDF_WIDTH[orientation]}`}
            >
              {sheet({ printedAt: stamp, medium: "pdf", ref: pdfRef })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/** The sheet's padding for each medium: the card's, none on paper, the PDF's margin. */
export const SHEET_PADDING: Record<SheetMedium, string> = {
  screen: "p-6",
  print: "",
  pdf: "p-8",
};
