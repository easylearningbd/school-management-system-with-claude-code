"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { StatusPill } from "@/components/shared/status-pill";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { ACADEMIC_PATH, SUBJECT_NOUNS } from "../../entities";
import { TYPE_LABEL } from "../rules";
import type { SubjectRow } from "../schemas";

// A-07 Subject list (Subject.png): Sr No, Name, Code, Type, Status, Action.
// Category is on the form only, as designed.

const COLUMNS: DataTableColumn<SubjectRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[36%] wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "code",
    header: "Code",
    className: "w-[14%] wrap-anywhere",
    cell: (row) => row.code,
  },
  {
    key: "type",
    header: "Type",
    className: "w-[12%]",
    cell: (row) => TYPE_LABEL[row.type],
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type SubjectListProps = {
  list: ListPage<SubjectRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function SubjectList({ list, remove }: SubjectListProps) {
  return (
    <RecordList
      nouns={SUBJECT_NOUNS}
      list={list}
      columns={COLUMNS}
      // Names may repeat; the code is unique, so the buttons say both.
      rowName={(row) => `${row.name} (${row.code})`}
      editHref={(row) => `${ACADEMIC_PATH.subjects}/${row.id}/edit`}
      remove={remove}
    />
  );
}
