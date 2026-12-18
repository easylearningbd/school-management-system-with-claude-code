"use client";

import { Eye, Upload } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { Badge } from "@/components/ui/badge";
import { IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import type { ListPage } from "@/lib/pagination";
import {
  HomeworkDocumentLink,
  HomeworkTypeBadge,
} from "../../components/homework-cells";
import { studentHomeworkPath } from "../../entities";
import { FILTER_PARAM } from "../../homework/filters";
import { STUDENT_HOMEWORK_MESSAGES as M } from "../rules";
import type { StudentHomeworkRow } from "../schemas";
import { SubmissionStatus } from "./submission-status";

// S-06 the student's homework (Student Dashboard/Homework 2.png): SL, Type,
// Subject, Date, Submission Date, Marks, Document, Status and Action, with
// Select Subject in the card's header. Status: a red "Not Submitted Yet",
// or a green "Submitted" with "Evaluated Marks:" below (and the marks once
// a teacher, or the auto-marking, has given them). Action: the upload icon
// while it is open, a grey "Closed" once it isn't, the eye once submitted;
// both icons open the homework's page.

const COLUMNS: DataTableColumn<StudentHomeworkRow>[] = [
  {
    key: "type",
    header: "Type",
    className: "w-[11%]",
    cell: (row) => <HomeworkTypeBadge type={row.type} label={row.typeLabel} />,
  },
  {
    key: "subject",
    header: "Subject",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.subjectName,
  },
  {
    key: "date",
    header: "Date",
    className: "w-[11%] whitespace-nowrap",
    cell: (row) => row.date,
  },
  {
    key: "submissionDate",
    header: "Submission Date",
    className: "w-[13%] whitespace-nowrap",
    cell: (row) => row.submissionDate,
  },
  {
    key: "marks",
    header: "Marks",
    className: "w-[7%]",
    cell: (row) => row.marks,
  },
  {
    key: "document",
    header: "Document",
    className: "w-[10%]",
    cell: (row) => (
      <HomeworkDocumentLink document={row.document} name={row.name} />
    ),
  },
  {
    key: "status",
    header: "Status",
    className: "w-[17%]",
    cell: (row) => (
      <SubmissionStatus
        submitted={row.state === "SUBMITTED"}
        evaluatedMarks={row.evaluatedMarks}
      />
    ),
  },
  {
    key: "action",
    header: "Action",
    className: "w-[8%] text-right",
    cell: (row) =>
      row.state === "CLOSED" ? (
        <Badge tone="neutral" dot={false}>
          {M.closed}
        </Badge>
      ) : (
        <span className="inline-flex justify-end">
          <IconLink
            label={
              row.state === "OPEN" ? `Submit ${row.name}` : `View ${row.name}`
            }
            icon={<Icon icon={row.state === "OPEN" ? Upload : Eye} size={16} />}
            href={studentHomeworkPath(row.id)}
          />
        </span>
      ),
  },
];

/** "Select Subject": the student's subjects, in the URL (?subject=). */
function SubjectFilter({
  subjects,
}: {
  subjects: readonly { id: number; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get(FILTER_PARAM.subject) ?? "";
  const value = subjects.some((subject) => String(subject.id) === current)
    ? current
    : "";
  return (
    <Select
      aria-label="Filter by subject"
      boxClassName="w-full sm:w-56"
      value={value}
      onChange={(event) => {
        const query = new URLSearchParams(searchParams);
        if (event.target.value) {
          query.set(FILTER_PARAM.subject, event.target.value);
        } else {
          query.delete(FILTER_PARAM.subject);
        }
        // Another subject starts again at page 1.
        query.delete("page");
        const queryString = query.toString();
        router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
          scroll: false,
        });
      }}
    >
      <option value="">Select Subject</option>
      {subjects.map((subject) => (
        <option key={subject.id} value={String(subject.id)}>
          {subject.label}
        </option>
      ))}
    </Select>
  );
}

export function StudentHomeworkList({
  list,
  subjects,
}: {
  list: ListPage<StudentHomeworkRow>;
  subjects: readonly { id: number; label: string }[];
}) {
  return (
    <RecordTable
      title="Homework"
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      tableClassName="min-w-[1000px]"
      headerAction={
        <div className="flex min-w-0 flex-1">
          <SubjectFilter subjects={subjects} />
        </div>
      }
    />
  );
}
