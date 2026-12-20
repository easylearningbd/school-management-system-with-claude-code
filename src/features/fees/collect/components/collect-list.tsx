"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { ButtonLink } from "@/components/ui/button";
import type { ListPage } from "@/lib/pagination";
import { FEES_PATH } from "../../entities";
import type { CollectStudentRow } from "../queries";
import { FEES_COLLECT_MESSAGES as M } from "../rules";

// The "Fees Collect" card of the search page (Fees Collect 2.png): the
// students who have fees in the working session and match the filters, by
// name; Collect opens one student's fees. Before Search it says what to do.

const COLUMNS: readonly DataTableColumn<CollectStudentRow>[] = [
  {
    key: "name",
    header: "Student Name",
    rowHeader: true,
    cell: (row) => row.name,
  },
  {
    key: "admissionNo",
    header: "Admission No",
    cell: (row) => row.admissionNo,
  },
  {
    key: "classSection",
    header: "Class (Section)",
    cell: (row) => row.classSection,
  },
  {
    key: "guardianName",
    header: "Guardian Name",
    cell: (row) => row.guardianName,
  },
  {
    key: "mobile",
    header: "Mobile Number",
    className: "whitespace-nowrap",
    cell: (row) => row.mobile,
  },
  {
    key: "action",
    header: "Action",
    className: "w-28 text-right",
    cell: (row) => (
      <ButtonLink
        href={FEES_PATH.collectStudent(row.id)}
        variant="outline"
        size="sm"
        aria-label={`Collect fees of ${row.name}`}
      >
        Collect
      </ButtonLink>
    ),
  },
];

const NOTHING_YET: ListPage<CollectStudentRow> = {
  rows: [],
  total: 0,
  page: 1,
  perPage: 10,
  pageCount: 1,
};

export function CollectList({
  list,
}: {
  /** null before Search is pressed. */
  list: ListPage<CollectStudentRow> | null;
}) {
  return (
    <RecordTable
      title="Fees Collect"
      list={list ?? NOTHING_YET}
      columns={COLUMNS}
      serialLabel={null}
      empty={list ? undefined : { title: M.chooseFilters, message: "" }}
    />
  );
}
