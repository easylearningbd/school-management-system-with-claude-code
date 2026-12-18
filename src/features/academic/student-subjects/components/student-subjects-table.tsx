"use client";

import { useId } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import { typeTone, type StudentSubjectRow } from "../rules";

// S-02 My Subjects (Subject 2.png): one card "Subject" with SL, Name, Code,
// Type (a badge: grey dot Theory, green dot Practical) and Teacher (the
// name, the email under it). Read-only: no buttons, filters or paging (a
// class has few subjects). On a phone the table scrolls sideways.

type Row = StudentSubjectRow & { id: number };

const COLUMNS: DataTableColumn<Row>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "code",
    header: "Code",
    className: "whitespace-nowrap",
    cell: (row) => row.code,
  },
  {
    key: "type",
    header: "Type",
    cell: (row) => (
      <Badge tone={typeTone(row.typeLabel)}>{row.typeLabel}</Badge>
    ),
  },
  {
    key: "teacher",
    header: "Teacher",
    cell: (row) => (
      <span className="flex flex-col gap-0.5">
        <span className="text-heading">{row.teacherName}</span>
        <span className="text-xs text-muted-foreground wrap-anywhere">
          {row.teacherEmail}
        </span>
      </span>
    ),
  },
];

export function StudentSubjectsTable({ rows }: { rows: StudentSubjectRow[] }) {
  const titleId = useId();
  return (
    <Card>
      <CardHeader title="Subject" titleId={titleId} />
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={rows.map((row) => ({ ...row, id: row.sl }))}
        firstSerial={1}
        serialLabel="SL"
        tableClassName="min-w-180"
      />
    </Card>
  );
}
