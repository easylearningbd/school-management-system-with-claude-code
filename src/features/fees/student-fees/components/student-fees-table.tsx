"use client";

import { useId } from "react";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { TablePagination } from "@/components/shared/table-pagination";
import { Badge } from "@/components/ui/badge";
import { firstSerial, type ListPage } from "@/lib/pagination";
import type { StudentFeeRow } from "../queries";
import { STUDENT_FEE_STATUS_LABEL, STUDENT_FEE_STATUS_TONE } from "../rules";

// A student's fees (Student Details Fees 2.png): SL, Group, Type, Due Date,
// Amount ($), Discount ($), Tax ($), Payable ($), Status, Fine Type,
// Percentage, Fine ($); by due date, 10 a page (?page=, ?perPage=). Read
// only, for admins, teachers and the student alike. The columns are
// functions, so it lives on the client.

const MONEY = "text-right whitespace-nowrap";

const COLUMNS: DataTableColumn<StudentFeeRow>[] = [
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
    className: "min-w-32 font-normal wrap-anywhere",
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
    className: MONEY,
    cell: (row) => row.amount,
  },
  {
    key: "discount",
    header: "Discount ($)",
    className: MONEY,
    cell: (row) => row.discount,
  },
  { key: "tax", header: "Tax ($)", className: MONEY, cell: (row) => row.tax },
  {
    key: "payable",
    header: "Payable ($)",
    className: MONEY,
    cell: (row) => row.payable,
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => (
      <Badge tone={STUDENT_FEE_STATUS_TONE[row.status]}>
        {STUDENT_FEE_STATUS_LABEL[row.status]}
      </Badge>
    ),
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
    key: "fine",
    header: "Fine ($)",
    className: MONEY,
    cell: (row) => row.fine,
  },
];

const TABLE_WIDTH = "min-w-275";

/** Student Details ▸ Fees: the table under the Fees Overview, no card title. */
export function StudentFeesTable({ page }: { page: ListPage<StudentFeeRow> }) {
  const titleId = useId();
  return (
    <div>
      <h3 id={titleId} className="sr-only">
        Fees
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={page.rows}
        firstSerial={firstSerial(page.page, page.perPage)}
        serialLabel="SL"
        tableClassName={TABLE_WIDTH}
        footer={
          page.total > 0 ? (
            <TablePagination
              page={page.page}
              perPage={page.perPage}
              pageCount={page.pageCount}
            />
          ) : null
        }
      />
    </div>
  );
}

/** S-04 (Student Dashboard/Fees.png): the same table in a card titled "Fees". */
export function StudentFeesCard({ page }: { page: ListPage<StudentFeeRow> }) {
  return (
    <RecordTable
      title="Fees"
      list={page}
      columns={COLUMNS}
      serialLabel="SL"
      tableClassName={TABLE_WIDTH}
    />
  );
}
