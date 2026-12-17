"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { SearchBox } from "@/components/shared/search-box";
import { StatusPill } from "@/components/shared/status-pill";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { EXAMINATION_PATH, MARKS_GRADE_NOUNS } from "../../entities";
import { GRADE_NAME_MAX_LENGTH } from "../rules";
import { MARKS_GRADE_MESSAGES, type MarksGradeRow } from "../schemas";

// A-19 Marks Grade list (Marks Grade 2.png): SL, Name, Point, Percent From,
// Percent Upto, Remarks, Status, Action, with "Enter Keyword" in the card's
// header. The widths follow the design.

const COLUMNS: DataTableColumn<MarksGradeRow>[] = [
  {
    key: "name",
    header: "Name",
    rowHeader: true,
    className: "w-[11%] wrap-anywhere",
    cell: (row) => row.name,
  },
  {
    key: "point",
    header: "Point",
    className: "w-[10%]",
    cell: (row) => row.point,
  },
  {
    key: "percentFrom",
    header: "Percent From",
    className: "w-[18%]",
    cell: (row) => row.percentFrom,
  },
  {
    key: "percentUpto",
    header: "Percent Upto",
    className: "w-[18%]",
    cell: (row) => row.percentUpto,
  },
  {
    key: "remarks",
    header: "Remarks",
    className: "w-[13%] wrap-anywhere",
    cell: (row) => row.remarks ?? "N/A",
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type MarksGradeListProps = {
  list: ListPage<MarksGradeRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function MarksGradeList({ list, remove }: MarksGradeListProps) {
  return (
    <RecordList
      nouns={MARKS_GRADE_NOUNS}
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      rowName={(row) => row.name}
      confirmTitle={(row) => MARKS_GRADE_MESSAGES.confirmDelete(row.name)}
      editHref={(row) => `${EXAMINATION_PATH.marksGrades}/${row.id}/edit`}
      remove={remove}
      headerAction={
        <SearchBox
          label="Search marks grades"
          maxLength={GRADE_NAME_MAX_LENGTH}
        />
      }
    />
  );
}
