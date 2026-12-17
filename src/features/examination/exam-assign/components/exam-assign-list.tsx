"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { EXAM_ASSIGN_NOUNS, examAssignEditPath } from "../../entities";
import type { ExamAssignFilterOptions, ExamAssignRow } from "../queries";
import { assignLabel, EXAM_ASSIGN_MESSAGES as M } from "../rules";
import { ExamAssignFilters } from "./exam-assign-filters";

// The Exam Assign table (Exam Assign 2.png): SL, Exam Title, Class
// (Section), Subjects, Total Mark, Mark Distribution (one line per part:
// title on the left, mark on the right) and Action (pencil, trash).

// Seven columns: below this the table scrolls sideways.
const TABLE_WIDTH = "min-w-240";

const COLUMNS: DataTableColumn<ExamAssignRow>[] = [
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
    cell: (row) => classSectionName(row.className, row.sectionName),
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
    className: "whitespace-nowrap",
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

const labelOf = (row: ExamAssignRow) =>
  assignLabel({
    examTypeName: row.examTypeName,
    className: row.className,
    sectionName: row.sectionName,
    subjectName: row.subjectName,
  });

export function ExamAssignList({
  list,
  filterOptions,
  remove,
}: {
  list: ListPage<ExamAssignRow>;
  filterOptions: ExamAssignFilterOptions;
  remove: (id: unknown) => Promise<ActionResult>;
}) {
  return (
    <RecordList
      nouns={EXAM_ASSIGN_NOUNS}
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      headerAction={<ExamAssignFilters options={filterOptions} />}
      tableClassName={TABLE_WIDTH}
      rowName={labelOf}
      confirmTitle={(row) => M.confirmDelete(labelOf(row))}
      describe={() => M.deleteDetail}
      editHref={(row) => examAssignEditPath(row.id)}
      remove={remove}
    />
  );
}
