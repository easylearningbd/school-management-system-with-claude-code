"use client";

import { FileChartColumn } from "lucide-react";
import { useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal, flushSync } from "react-dom";
import { Card, CardHeader } from "@/components/shared/card";
import { SheetFooter, SheetHeader } from "@/components/shared/print-sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { downloadSheetPdf } from "@/lib/pdf-download";
import type { StudentMarksheet as Marksheet } from "../queries";
import { marksheetPdfName, RESULT_MESSAGES as M } from "../rules";

// S-09 Marksheet, the result under the Filtering card: the student's own
// marksheet on paper (the school's header, MARKSHEET, who and which exam,
// the subjects, the totals, the footer) and Download PDF, the same sheet on
// one A4 portrait page. Paper-white also in the dark theme, so the colours
// are fixed, as on the other printable sheets.

type SheetProps = {
  marksheet: Marksheet;
  year: number;
  /** The PDF's copy is laid out at a fixed width; the page's fills the card. */
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

function MarksheetPaper({ marksheet, year, className = "", ref }: SheetProps) {
  const { sheet } = marksheet;
  const cell = "border border-slate-300 px-3 py-2";
  return (
    <div ref={ref} className={`bg-white p-8 text-slate-900 ${className}`}>
      <SheetHeader title="MARKSHEET">
        <span className="font-semibold">{marksheet.examTypeName}</span>
      </SheetHeader>
      <dl className="mt-5 grid gap-x-8 gap-y-2 rounded-lg border border-slate-300 px-5 py-4 text-sm sm:grid-cols-2">
        <Info label="Student Name">{marksheet.studentName}</Info>
        <Info label="Admission No">{marksheet.admissionNo}</Info>
        <Info label="Roll">{marksheet.roll}</Info>
        <Info label="Class (Section)">{marksheet.classSection}</Info>
        <Info label="Exam Type">{marksheet.examTypeName}</Info>
      </dl>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <caption className="sr-only">
            {marksheet.examTypeName} marks of {marksheet.studentName}
          </caption>
          <thead className="bg-slate-100">
            <tr>
              <th scope="col" className={`${cell} text-left font-semibold`}>
                Subject Code
              </th>
              <th scope="col" className={`${cell} text-left font-semibold`}>
                Subject Name
              </th>
              <th scope="col" className={`${cell} text-center font-semibold`}>
                Full Mark
              </th>
              <th scope="col" className={`${cell} text-center font-semibold`}>
                Obtained Mark
              </th>
              <th scope="col" className={`${cell} text-center font-semibold`}>
                Grade
              </th>
              <th scope="col" className={`${cell} text-center font-semibold`}>
                Point
              </th>
            </tr>
          </thead>
          <tbody>
            {sheet.lines.map((line) => (
              <tr key={line.code}>
                <td className={`${cell} font-mono`}>{line.code}</td>
                <th scope="row" className={`${cell} text-left font-medium`}>
                  {line.name}
                </th>
                <td className={`${cell} text-center tabular-nums`}>
                  {line.full}
                </td>
                <td
                  className={`${cell} text-center tabular-nums ${
                    line.absent ? "font-semibold text-red-600" : ""
                  }`}
                >
                  {line.obtained}
                </td>
                <td className={`${cell} text-center font-semibold`}>
                  {line.grade}
                </td>
                <td className={`${cell} text-center tabular-nums`}>
                  {line.point}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Total label="Total">{sheet.total}</Total>
        <Total label="Percentage">{sheet.percentage}</Total>
        <Total label="GPA">{sheet.gpa}</Total>
        <Total label="Result">
          <span
            className={
              sheet.result === "Pass" ? "text-emerald-700" : "text-red-600"
            }
          >
            {sheet.result}
          </span>
        </Total>
      </dl>
      <SheetFooter year={year} />
    </div>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="font-semibold">{label}:</dt>
      <dd className="text-slate-600">{children}</dd>
    </div>
  );
}

function Total({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-300 px-4 py-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 text-base font-bold tabular-nums">{children}</dd>
    </div>
  );
}

type StudentMarksheetProps = { marksheet: Marksheet; year: number };

export function StudentMarksheet({ marksheet, year }: StudentMarksheetProps) {
  const pdfRef = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);

  async function download(): Promise<void> {
    try {
      // Laid out off-screen (not display:none) so it can be drawn.
      flushSync(() => setPrinting(true));
      const node = pdfRef.current;
      if (!node) throw new Error("The marksheet did not render");
      await downloadSheetPdf(
        node,
        marksheetPdfName(marksheet.examTypeName, marksheet.admissionNo),
        "portrait",
      );
    } catch {
      toast.error(M.pdfFailed);
    } finally {
      setPrinting(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Marksheet"
        action={
          <Button
            size="lg"
            icon={<Icon icon={FileChartColumn} size={16} />}
            loading={printing}
            loadingText="Preparing…"
            onClick={() => void download()}
          >
            Download PDF
          </Button>
        }
      />
      <div className="p-6">
        <MarksheetPaper
          marksheet={marksheet}
          year={year}
          className="mx-auto max-w-[860px] rounded-xl border border-border"
        />
      </div>
      {printing
        ? createPortal(
            <div
              aria-hidden="true"
              inert
              className="pointer-events-none fixed top-0 left-[-10000px]"
            >
              <MarksheetPaper
                ref={pdfRef}
                marksheet={marksheet}
                year={year}
                className="w-[794px]"
              />
            </div>,
            document.body,
          )
        : null}
    </Card>
  );
}
