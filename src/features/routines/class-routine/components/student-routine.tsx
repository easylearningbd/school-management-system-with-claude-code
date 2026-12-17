"use client";

import { Download, Printer } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Card, CardHeader } from "@/components/shared/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { formatDateTime } from "@/lib/format";
import { SCHOOL_INFO } from "@/lib/school";
import { cellKey, periodsByCell } from "../calendar";
import type { StudentClassRoutine } from "../queries";
import {
  CLASS_ROUTINE_MESSAGES as M,
  DAY_LABEL,
  routinePdfName,
  WEEKDAYS,
} from "../rules";

// S-03 Class Routine (Student Dashboard/Class Routine.png): the student's
// own routine as a printable sheet: logo, school name and address, CLASS
// ROUTINE, the class, section and print time, then a table of days ×
// Class slots. Print Now prints the sheet alone (A4 landscape; the print
// styles hide everything else). Pdf Download draws the same sheet into an
// A4 landscape PDF: html-to-image takes a picture of the sheet as it is on
// the page and jsPDF puts it on the page, so the PDF matches what is shown
// (PRD §8.3).

const A4 = { width: 297, height: 210 } as const;
const PDF_MARGIN = 10;

export function StudentRoutine({
  routine,
  printedAt,
}: {
  routine: StudentClassRoutine;
  /** "15 Dec 2026, 05:40 AM": when the page was made; renewed on print. */
  printedAt: string;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [stamp, setStamp] = useState(printedAt);
  const [making, setMaking] = useState(false);

  /** The sheet says when it was printed: now. */
  function restamp(): void {
    flushSync(() => setStamp(formatDateTime(new Date())));
  }

  function print(): void {
    restamp();
    window.print();
  }

  async function download(): Promise<void> {
    const sheet = sheetRef.current;
    if (!sheet) return;
    setMaking(true);
    try {
      restamp();
      // Loaded on demand: only this button needs them.
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      const image = await toPng(sheet, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const { width, height } = pdf.getImageProperties(image);
      // As large as the page allows, keeping the sheet's shape.
      const scale = Math.min(
        (A4.width - 2 * PDF_MARGIN) / width,
        (A4.height - 2 * PDF_MARGIN) / height,
      );
      const w = width * scale;
      const h = height * scale;
      // Stored uncompressed, the sheet's pixels make a file of about 9 MB;
      // deflated ("FAST"), a few hundred KB, with no loss.
      pdf.addImage(
        image,
        "PNG",
        (A4.width - w) / 2,
        PDF_MARGIN,
        w,
        h,
        undefined,
        "FAST",
      );
      pdf.save(routinePdfName(routine.className, routine.sectionName));
    } catch {
      toast.error(M.pdfFailed);
    } finally {
      setMaking(false);
    }
  }

  const cells = periodsByCell(routine.periods);

  return (
    <Card className="print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
      <div className="print:hidden">
        <CardHeader
          title="Class Routine"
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
                Pdf Download
              </Button>
            </div>
          }
        />
      </div>
      {/* Wide on a phone: the sheet scrolls sideways (PRD §8.3). */}
      <div className="overflow-x-auto p-4 md:p-6 print:overflow-visible print:p-0">
        <div
          ref={sheetRef}
          aria-label="Class routine, printable"
          role="region"
          // Always paper-white, also in the dark theme: it is what prints.
          className="mx-auto min-w-[900px] bg-white p-8 text-slate-900 print:min-w-0 print:p-0"
        >
          <header className="flex flex-col items-center gap-1 text-center">
            <Image
              src={SCHOOL_INFO.logo}
              alt=""
              width={246}
              height={32}
              unoptimized
              className="h-9 w-auto"
            />
            <p className="mt-1 text-xl font-bold">{SCHOOL_INFO.name}</p>
            {SCHOOL_INFO.address ? (
              <p className="text-sm text-slate-600">{SCHOOL_INFO.address}</p>
            ) : null}
            <h2 className="mt-2 text-lg font-bold tracking-wider text-sunrise-700">
              CLASS ROUTINE
            </h2>
            <p className="flex flex-wrap justify-center gap-x-6 text-sm">
              <span>
                Class: <strong>{routine.className}</strong>
              </span>
              <span>
                Section: <strong>{routine.sectionName}</strong>
              </span>
              <span>
                Printed At: <strong>{stamp}</strong>
              </span>
            </p>
          </header>
          {routine.slots.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-600">
              {M.noSlots}
            </p>
          ) : (
            <table className="mt-5 w-full border-collapse text-sm [print-color-adjust:exact]">
              <caption className="sr-only">
                Class routine of {routine.className} ({routine.sectionName})
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="border border-slate-300 bg-slate-100 px-3 py-2 text-left font-semibold"
                  >
                    Day
                  </th>
                  {routine.slots.map((slot) => (
                    <th
                      key={slot.id}
                      scope="col"
                      className="border border-slate-300 bg-slate-100 px-3 py-2 text-center font-semibold whitespace-nowrap tabular-nums"
                    >
                      {slot.label12}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((day) => (
                  <tr key={day}>
                    <th
                      scope="row"
                      className="border border-slate-300 px-3 py-2 text-left font-semibold"
                    >
                      {DAY_LABEL[day]}
                    </th>
                    {routine.slots.map((slot) => {
                      const period = cells.get(cellKey(day, slot.id));
                      return (
                        <td
                          key={slot.id}
                          className="border border-slate-300 px-3 py-2 text-center align-middle"
                        >
                          {period ? (
                            <>
                              <span className="block font-semibold">
                                {period.subjectName}
                              </span>
                              <span className="block">
                                {period.teacherName}
                              </span>
                              <span className="block text-slate-600">
                                Room No: {period.roomNo}
                              </span>
                            </>
                          ) : (
                            "-"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Card>
  );
}
