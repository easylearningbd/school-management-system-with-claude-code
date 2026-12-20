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

// A student's fees, by due date, 10 a page (?page=, ?perPage=), read only.
// Student Details ▸ Fees (Student Details Fees 2.png): SL, Group, Type, Due
// Date, Amount ($), Discount ($), Tax ($), Payable ($), Status, Fine Type,
// Percentage, Fine ($). S-04 (Student Dashboard/Fees.png): Type, Due Date,
// the Amount + Tax + Fine breakdown, Amount, Status, Percentage, Fine
// Amount ($), Discount, Payable ($) and the payment's Details; the
// design's Action column waits for online payment (OQ-13). Each figure is
// the same line as on Student Details, so the totals match. The columns
// are functions, so it lives on the client.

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

/** "120.00 + 0.00 + 5.00": Amount + Tax + Fine, a fine above 0 in red. */
function Breakdown({ row }: { row: StudentFeeRow }) {
  return (
    <>
      {row.amount} + {row.tax} +{" "}
      <span
        className={row.hasFine ? "font-medium text-danger-text" : undefined}
      >
        {row.fine}
      </span>
    </>
  );
}

const MY_COLUMNS: DataTableColumn<StudentFeeRow>[] = [
  {
    key: "type",
    header: "Type",
    rowHeader: true,
    className: "min-w-32 font-normal break-words",
    cell: (row) => row.type,
  },
  {
    key: "dueDate",
    header: "Due Date",
    className: "whitespace-nowrap",
    cell: (row) => row.dueDate,
  },
  {
    key: "breakdown",
    header: "Amount ($) + Tax + Fine Amount",
    className: "whitespace-nowrap tabular-nums",
    cell: (row) => <Breakdown row={row} />,
  },
  {
    key: "amount",
    header: "Amount",
    className: MONEY,
    cell: (row) => row.amount,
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
    key: "percentage",
    header: "Percentage",
    className: "whitespace-nowrap",
    cell: (row) => row.percentage,
  },
  {
    key: "fine",
    header: "Fine Amount ($)",
    className: MONEY,
    cell: (row) => row.fine,
  },
  {
    key: "discount",
    header: "Discount",
    className: MONEY,
    cell: (row) => row.discount,
  },
  {
    key: "payable",
    header: "Payable ($)",
    className: MONEY,
    cell: (row) => row.payable,
  },
  {
    key: "details",
    header: "Details",
    // "Online Payment #XT4OXRD7…" may wrap, so the table still fits at 1600 px.
    className: "min-w-28",
    // The method, and a long reference cut: the whole one on hover.
    cell: (row) =>
      row.payment ? (
        <span title={row.payment.reference}>{row.payment.details}</span>
      ) : (
        "—"
      ),
  },
];

/** S-04 (Student Dashboard/Fees.png): the student's own fees in a "Fees" card. */
export function MyFeesCard({ page }: { page: ListPage<StudentFeeRow> }) {
  return (
    <RecordTable
      title="Fees"
      list={page}
      columns={MY_COLUMNS}
      serialLabel={null}
      tableClassName={TABLE_WIDTH}
    />
  );
}
