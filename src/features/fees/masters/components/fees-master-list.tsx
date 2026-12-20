"use client";

import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordList } from "@/components/shared/record-list";
import { SearchBox } from "@/components/shared/search-box";
import { StatusPill } from "@/components/shared/status-pill";
import type { ActionResult } from "@/lib/action-result";
import type { ListPage } from "@/lib/pagination";
import { FEES_MASTER_NOUNS, FEES_PATH } from "../../entities";
import { FEES_MASTER_MESSAGES as M } from "../rules";
import type { FeesMasterRow } from "../schemas";

// A-45 Fees Master list (Fees Master 2.png): SL, Group, Type, Due Date,
// Amount ($), Fine Type, Percentage, Fine Amount ($), Status, Action, with
// "Search" in the card's header. Amounts carry no symbol: the header says $.

const COLUMNS: DataTableColumn<FeesMasterRow>[] = [
  {
    key: "group",
    header: "Group",
    className: "min-w-32 wrap-anywhere",
    cell: (row) => row.group,
  },
  {
    key: "type",
    header: "Type",
    rowHeader: true,
    className: "min-w-36 wrap-anywhere",
    cell: (row) => row.type,
  },
  {
    key: "dueDate",
    header: "Due Date",
    className: "whitespace-nowrap",
    cell: (row) => row.dueDate,
  },
  {
    key: "amount",
    header: "Amount ($)",
    className: "whitespace-nowrap",
    cell: (row) => row.amount,
  },
  {
    key: "fineType",
    header: "Fine Type",
    className: "whitespace-nowrap",
    cell: (row) => row.fineType,
  },
  {
    key: "percentage",
    header: "Percentage",
    className: "whitespace-nowrap",
    cell: (row) => row.percentage,
  },
  {
    key: "fineAmount",
    header: "Fine Amount ($)",
    className: "whitespace-nowrap",
    cell: (row) => row.fineAmount,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusPill status={row.status} />,
  },
];

type FeesMasterListProps = {
  list: ListPage<FeesMasterRow>;
  remove: (id: unknown) => Promise<ActionResult>;
};

export function FeesMasterList({ list, remove }: FeesMasterListProps) {
  return (
    <RecordList
      nouns={FEES_MASTER_NOUNS}
      list={list}
      columns={COLUMNS}
      serialLabel="SL"
      rowName={(row) => `${row.group} – ${row.type}`}
      confirmTitle={(row) => M.confirmDelete(row.group, row.type)}
      describe={() => "The fees master will be deleted."}
      editHref={(row) => FEES_PATH.editMaster(row.id)}
      remove={remove}
      tableClassName="min-w-[1000px]"
      headerAction={
        <SearchBox label="Search fees masters" placeholder="Search" />
      }
    />
  );
}
