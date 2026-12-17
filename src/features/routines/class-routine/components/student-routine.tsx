"use client";

import { Download, Printer } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Card, CardHeader } from "@/components/shared/card";
import { SheetHeader } from "@/components/shared/print-sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { formatDateTime } from "@/lib/format";
import { downloadSheetPdf } from "@/lib/pdf-download";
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
// A4 landscape PDF (downloadSheetPdf), so the PDF matches what is shown
// (PRD §8.3). The sheet has no footer: S-03 is drawn without one.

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
      await downloadSheetPdf(
        sheet,
        routinePdfName(routine.className, routine.sectionName),
      );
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
          <SheetHeader title="CLASS ROUTINE">
            <span>
              Class: <strong>{routine.className}</strong>
            </span>
            <span>
              Section: <strong>{routine.sectionName}</strong>
            </span>
            <span>
              Printed At: <strong>{stamp}</strong>
            </span>
          </SheetHeader>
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
