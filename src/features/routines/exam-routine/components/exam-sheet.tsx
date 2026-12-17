"use client";

import { useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal, flushSync } from "react-dom";
import { SheetFooter, SheetHeader } from "@/components/shared/print-sheet";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { formatDateTime, todayAtSchool } from "@/lib/format";
import { downloadSheetPdf } from "@/lib/pdf-download";
import { classSectionName, slotLabel } from "../../class-routine/rules";
import type { ExamSheet } from "../queries";
import {
  EXAM_ROUTINE_MESSAGES as M,
  examDateLabel,
  examGrid,
  examRoutinePdfName,
  examWeekday,
} from "../rules";

// One exam's papers, as the View modal and the student's page show them
// (Exam Routine View.png), and as the PDF draws them (Exam Routine PDF):
// the school's header, EXAM ROUTINE, the class, exam type and print time,
// a Day/Time table of the dates × the Exam slots the exam uses, and the
// footer, which only this sheet has (the class routine's has none).

/** "Type: Final Exam   Class (Section): Three (B)" above the table. */
export function ExamSheetSummary({ sheet }: { sheet: ExamSheet }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-border px-5 py-4 text-sm">
      <p className="flex items-center gap-2">
        <span className="text-muted-foreground">Type:</span>
        <Badge tone="neutral" className="bg-card">
          {sheet.examTypeName}
        </Badge>
      </p>
      <p className="flex items-center gap-2">
        <span className="text-muted-foreground">Class (Section):</span>
        <Badge tone="neutral" className="bg-card">
          {classSectionName(sheet.className, sheet.sectionName)}
        </Badge>
      </p>
    </div>
  );
}

/** Date (with its weekday), Subject, Time Schedule, Class Room: one row a paper. */
export function ExamPapersTable({ sheet }: { sheet: ExamSheet }) {
  const head = "h-11 px-4 font-medium text-muted-foreground";
  const cell = "border-r border-border px-4 py-3 last:border-r-0";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] border-collapse text-sm">
        <caption className="sr-only">
          {sheet.examTypeName} routine of{" "}
          {classSectionName(sheet.className, sheet.sectionName)}
        </caption>
        <thead className="bg-muted/60">
          <tr className="border-b border-border">
            <th scope="col" className={`${head} w-[22%] text-left`}>
              Date
            </th>
            <th
              scope="col"
              className={`${head} border-l border-border text-left`}
            >
              Subject
            </th>
            <th
              scope="col"
              className={`${head} border-l border-border text-left`}
            >
              Time Schedule
            </th>
            <th
              scope="col"
              className={`${head} w-[18%] border-l border-border text-center`}
            >
              Class Room
            </th>
          </tr>
        </thead>
        <tbody>
          {sheet.papers.map((paper) => (
            <tr
              key={`${paper.examDate}-${paper.timeScheduleId}`}
              className="border-b border-border last:border-b-0"
            >
              <th scope="row" className={`${cell} text-left font-normal`}>
                <span className="flex flex-col items-start gap-1.5">
                  <span className="font-semibold whitespace-nowrap">
                    {examDateLabel(paper.examDate)}
                  </span>
                  <Badge tone="neutral" className="bg-card">
                    {examWeekday(paper.examDate)}
                  </Badge>
                </span>
              </th>
              <td className={`${cell} font-semibold wrap-anywhere`}>
                {paper.subjectName}
              </td>
              <td
                className={`${cell} whitespace-nowrap text-muted-foreground tabular-nums`}
              >
                {slotLabel(paper)}
              </td>
              <td className={`${cell} text-center`}>
                <Badge tone="neutral" className="bg-card">
                  {paper.roomNo}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type PrintableExamSheetProps = {
  sheet: ExamSheet;
  /** "15 Dec 2026, 03:45 AM" */
  printedAt: string;
  year: number;
  ref?: Ref<HTMLDivElement>;
};

/** The PDF's page: always paper-white, also in the dark theme. */
export function PrintableExamSheet({
  sheet,
  printedAt,
  year,
  ref,
}: PrintableExamSheetProps) {
  const { columns, rows } = examGrid(sheet.papers);
  const border = "border border-slate-300 px-3 py-2.5";
  return (
    <div ref={ref} className="w-[1000px] bg-white p-8 text-slate-900">
      <SheetHeader title="EXAM ROUTINE">
        <Meta label="Class">
          {classSectionName(sheet.className, sheet.sectionName)}
        </Meta>
        <Meta label="Exam Type">{sheet.examTypeName}</Meta>
        <Meta label="Printed At">{printedAt}</Meta>
      </SheetHeader>
      <hr className="mt-4 border-slate-200" />
      <table className="mt-5 w-full border-collapse text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${border} w-[14%] font-semibold`}>
              Day/Time
            </th>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={`${border} font-semibold whitespace-nowrap tabular-nums`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.examDate}>
              <th scope="row" className={`${border} text-center`}>
                <span className="block font-semibold whitespace-nowrap">
                  {row.dateLabel}
                </span>
                <span className="block text-xs font-normal text-slate-500">
                  {row.weekday}
                </span>
              </th>
              {row.cells.map((paper, index) => (
                <td
                  key={columns[index]?.id ?? index}
                  className={`${border} text-center align-middle`}
                >
                  {paper ? (
                    <>
                      <span className="block font-semibold">
                        {paper.subjectName}
                      </span>
                      <span className="block font-mono text-xs">
                        Room No: {paper.roomNo}
                      </span>
                    </>
                  ) : (
                    "-"
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <SheetFooter year={year} />
    </div>
  );
}

/** "Class: Three (B)": the label bold, the value plain (the PDF design). */
function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span>
      <strong>{label}:</strong>{" "}
      <span className="text-slate-600">{children}</span>
    </span>
  );
}

/**
 * Makes an exam's PDF: renders its sheet off-screen (laid out, not
 * display:none, so it can be drawn), draws it with downloadSheetPdf and
 * removes it again. Render `sheet` somewhere in the component.
 */
export function useExamPdf(): {
  download: (sheet: ExamSheet) => Promise<void>;
  busy: boolean;
  sheet: ReactNode;
} {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [job, setJob] = useState<{
    sheet: ExamSheet;
    printedAt: string;
    year: number;
  } | null>(null);

  async function download(sheet: ExamSheet): Promise<void> {
    try {
      // The sheet says when it was printed: now, at the school.
      flushSync(() =>
        setJob({
          sheet,
          printedAt: formatDateTime(new Date()),
          year: Number(todayAtSchool().slice(0, 4)),
        }),
      );
      const node = sheetRef.current;
      if (!node) throw new Error("The exam sheet did not render");
      await downloadSheetPdf(
        node,
        examRoutinePdfName(
          sheet.examTypeName,
          sheet.className,
          sheet.sectionName,
        ),
      );
    } catch {
      toast.error(M.pdfFailed);
    } finally {
      setJob(null);
    }
  }

  const sheet = job
    ? createPortal(
        <div
          aria-hidden="true"
          inert
          className="pointer-events-none fixed top-0 left-[-10000px]"
        >
          <PrintableExamSheet
            ref={sheetRef}
            sheet={job.sheet}
            printedAt={job.printedAt}
            year={job.year}
          />
        </div>,
        document.body,
      )
    : null;

  return { download, busy: job !== null, sheet };
}
