"use client";

import Link from "next/link";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { RecordTable } from "@/components/shared/record-table";
import { StatusPill } from "@/components/shared/status-pill";
import { PhotoAvatar } from "@/components/ui/avatar";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import type { ListPage } from "@/lib/pagination";
import {
  STUDENT_NOUNS,
  studentDetailsPath,
  studentEditPath,
} from "../../entities";
import { GENDER_LABEL, STUDENT_MESSAGES } from "../rules";
import type { StudentChoice, StudentRow } from "../schemas";
import { StudentFilters } from "./student-filters";

// The Student List table (Student List 2.png): SL, Name (photo, name and
// Admission No), Roll No, Department, Class (Section), Guardian, Gender,
// Mobile, Status. The admin's list (A-31) adds the row checkboxes and
// Action; the teacher's (T-02, Teacher Student List 2.png) is the same,
// read-only. A name opens the student's details.

const NA = "N/A";
const TITLE = "Student List";
// Eleven columns: below this the table scrolls sideways.
const TABLE_WIDTH = "min-w-275";

function columnsFor(role: "admin" | "teacher"): DataTableColumn<StudentRow>[] {
  return [
    {
      key: "name",
      header: "Name",
      rowHeader: true,
      className: "min-w-52",
      cell: (row) => (
        <span className="flex items-center gap-3">
          <PhotoAvatar
            src={row.imageFileId === null ? null : fileUrl(row.imageFileId)}
          />
          <span className="flex min-w-0 flex-col">
            <Link
              href={studentDetailsPath(role, row.id)}
              className="wrap-anywhere text-heading hover:text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {row.name}
            </Link>
            <span className="text-xs font-normal text-muted-foreground">
              {row.admissionNo}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: "rollNo",
      header: "Roll No",
      cell: (row) => row.rollNo ?? NA,
    },
    {
      key: "department",
      header: "Department",
      className: "wrap-anywhere",
      cell: (row) => row.departmentName ?? NA,
    },
    {
      key: "class",
      header: "Class (Section)",
      cell: (row) =>
        row.className === null ? (
          NA
        ) : (
          <span className="flex flex-col">
            <span>{row.className}</span>
            <span className="text-xs text-muted-foreground">
              {row.sectionName}
            </span>
          </span>
        ),
    },
    {
      key: "guardian",
      header: "Guardian",
      className: "wrap-anywhere",
      cell: (row) => row.guardianName,
    },
    {
      key: "gender",
      header: "Gender",
      cell: (row) => (row.gender ? GENDER_LABEL[row.gender] : NA),
    },
    {
      key: "mobile",
      header: "Mobile",
      className: "whitespace-nowrap",
      cell: (row) => row.mobile ?? NA,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusPill status={row.status} />,
    },
  ];
}

type StudentListProps = {
  list: ListPage<StudentRow>;
  /** The Select Class / Select Section filters' choices. */
  classes: readonly ClassSectionChoice[];
  /** The Select Department filter's choices. */
  departments: readonly StudentChoice[];
  /** deleteStudent on the admin's list; left out, the list is read-only. */
  remove?: (id: unknown) => Promise<ActionResult>;
};

export function StudentList({
  list,
  classes,
  departments,
  remove,
}: StudentListProps) {
  const filters = (
    <StudentFilters classes={classes} departments={departments} />
  );
  if (!remove) {
    return (
      <RecordTable
        title={TITLE}
        list={list}
        columns={columnsFor("teacher")}
        serialLabel="SL"
        headerAction={filters}
        tableClassName={TABLE_WIDTH}
      />
    );
  }
  return (
    <RecordList
      nouns={STUDENT_NOUNS}
      title={TITLE}
      list={list}
      columns={columnsFor("admin")}
      serialLabel="SL"
      selectable
      headerAction={filters}
      tableClassName={TABLE_WIDTH}
      // Names may repeat; the Admission No is unique, so buttons say both.
      rowName={(row) => `${row.name} (${row.admissionNo})`}
      confirmTitle={(row) => `Delete ${row.name}?`}
      describe={() => STUDENT_MESSAGES.deleteAlso}
      editHref={(row) => studentEditPath(row.id)}
      remove={remove}
    />
  );
}
