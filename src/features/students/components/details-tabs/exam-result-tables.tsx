"use client";

import { useId, type ReactNode } from "react";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import type {
  StudentExamResult,
  StudentExamRow,
} from "@/features/examination/results/queries";
import type { MarksheetLine } from "@/features/examination/results/rules";

// The Exam and Result tabs' tables (A-55, T-18), once there is something to
// show: the columns are functions, so they live on the client.

const EXAM_COLUMNS: DataTableColumn<StudentExamRow>[] = [
  {
    key: "examType",
    header: "Exam Title",
    className: "wrap-anywhere",
    cell: (row) => row.examTypeName,
  },
  {
    key: "class",
    header: "Class (Section)",
    className: "wrap-anywhere",
    cell: (row) => row.classSection,
  },
  {
    key: "subject",
    header: "Subjects",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.subjectName,
  },
  {
    key: "total",
    header: "Total Mark",
    className: "text-right whitespace-nowrap",
    cell: (row) => row.totalMark,
  },
  {
    key: "parts",
    header: "Mark Distribution",
    className: "min-w-48",
    cell: (row) => (
      <dl className="flex flex-col gap-1">
        {row.parts.map((part) => (
          <div key={part.title} className="flex justify-between gap-6">
            <dt className="wrap-anywhere">{part.title}</dt>
            <dd className="whitespace-nowrap">{part.mark}</dd>
          </div>
        ))}
      </dl>
    ),
  },
];

/** The Exam tab: the exam assigns of the student's class and section. */
export function ExamAssignsTable({ rows }: { rows: StudentExamRow[] }) {
  const titleId = useId();
  return (
    <div>
      <h3 id={titleId} className="sr-only">
        Exams
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={EXAM_COLUMNS}
        rows={rows}
        firstSerial={1}
        serialLabel={null}
        tableClassName="min-w-200"
      />
    </div>
  );
}

type ResultRow = MarksheetLine & { id: string };

const RESULT_COLUMNS: DataTableColumn<ResultRow>[] = [
  {
    key: "code",
    header: "Subject Code",
    className: "font-mono whitespace-nowrap",
    cell: (row) => row.code,
  },
  {
    key: "name",
    header: "Subject Name",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.name,
  },
  { key: "type", header: "Type", cell: (row) => row.type },
  {
    key: "mark",
    header: "Mark",
    className: "text-right whitespace-nowrap tabular-nums",
    cell: (row) =>
      row.absent ? (
        <span className="font-medium text-danger-text">{row.mark}</span>
      ) : (
        row.mark
      ),
  },
  {
    key: "grade",
    header: "Grade",
    className: "text-center font-semibold",
    cell: (row) => row.grade,
  },
];

/** The Result tab's table of one exam, and its totals under it. */
export function ExamResultTable({ result }: { result: StudentExamResult }) {
  const titleId = useId();
  const { sheet } = result;
  const rows = sheet.lines.map((line) => ({ ...line, id: line.code }));
  return (
    <section className="flex flex-col gap-3">
      <h3 id={titleId} className="text-base font-semibold text-heading">
        {result.leftClassSection === null
          ? result.examTypeName
          : `${result.examTypeName}: ${result.leftClassSection}`}
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={RESULT_COLUMNS}
        rows={rows}
        firstSerial={1}
        serialLabel={null}
      />
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Figure label="Total">{sheet.total}</Figure>
        <Figure label="Percentage">{sheet.percentage}</Figure>
        <Figure label="GPA">{sheet.gpa}</Figure>
        <Figure label="Result">
          {sheet.result === "Pass" || sheet.result === "Fail" ? (
            <Badge tone={sheet.result === "Pass" ? "success" : "danger"}>
              {sheet.result}
            </Badge>
          ) : (
            <Badge tone="neutral">{sheet.result}</Badge>
          )}
        </Figure>
      </dl>
    </section>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-heading tabular-nums">
        {children}
      </dd>
    </div>
  );
}
