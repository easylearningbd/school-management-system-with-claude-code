"use client";

import { Download, Printer } from "lucide-react";
import { type ReactNode, type Ref, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Card, CardHeader } from "@/components/shared/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { formatDateTime } from "@/lib/format";
import { downloadSheetPdf } from "@/lib/pdf-download";
import { ATTENDANCE_MESSAGES as M } from "../rules";

// The attendance reports' "Attendance" card (Daily Attendance Report
// 2.png, Attendance 2.png): Print Now and the PDF button, then the sheet.
// The screen shows the sheet with a page of rows. Print Now prints a copy
// with every row, alone on A4 landscape (the page's print styles hide the
// rest). The PDF button draws that copy off-screen, about an A4 landscape
// page wide, on as many pages as it needs (downloadSheetPdf, fit "width").
// Both renew the sheet's Printed At first.

/** Where a copy of the sheet is drawn. */
export type SheetMedium = "screen" | "print" | "pdf";

export type SheetProps = {
  printedAt: string;
  medium: SheetMedium;
  /** The PDF's copy: the element that is drawn. */
  ref?: Ref<HTMLDivElement>;
};

type PrintableCardProps = {
  /** "PDF Download" (the report) or "Pdf Download" (Attendance 2.png). */
  downloadLabel: string;
  fileName: string;
  /** When the page was made: "19 Dec 2026, 10:05 AM". */
  printedAt: string;
  /** A copy of the sheet: a page of rows on screen, every row on paper. */
  sheet: (props: SheetProps) => ReactNode;
  /** Under the screen's sheet: its pagination. */
  footer?: ReactNode;
};

export function PrintableCard({
  downloadLabel,
  fileName,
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
      await downloadSheetPdf(node, fileName, "landscape", { fit: "width" });
    } catch {
      toast.error(M.pdfFailed);
    } finally {
      setMaking(false);
    }
  }

  return (
    <>
      <Card className="print:hidden">
        <CardHeader
          title="Attendance"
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
              className="pointer-events-none fixed top-0 left-[-10000px] w-[1123px]"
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
