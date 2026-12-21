"use client";

import { useId } from "react";
import { Card, CardHeader } from "@/components/shared/card";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { Badge } from "@/components/ui/badge";
import type { PromotionHistoryRow } from "../queries";
import { PROMOTION_RESULT_INFO } from "../rules";

// Student Details ▸ Profile (A-55, T-18): every promotion of the student
// (A-34), newest first, in every session: Date, From and To ("One (A), Roll
// 5"), Session ("2026", or "2026 → 2027" into the next session) and the
// Final Exam's Result when promoted. None: "No Data Available".

const COLUMNS: DataTableColumn<PromotionHistoryRow>[] = [
  {
    key: "date",
    header: "Date",
    className: "whitespace-nowrap",
    cell: (row) => row.date,
  },
  {
    key: "from",
    header: "From",
    className: "wrap-anywhere",
    cell: (row) => row.from,
  },
  {
    key: "to",
    header: "To",
    className: "wrap-anywhere",
    cell: (row) => row.to,
  },
  {
    key: "session",
    header: "Session",
    className: "whitespace-nowrap",
    cell: (row) => row.session,
  },
  {
    key: "result",
    header: "Result",
    cell: (row) => {
      const info = PROMOTION_RESULT_INFO[row.result];
      return <Badge tone={info.tone}>{info.label}</Badge>;
    },
  },
];

export function PromotionHistory({ rows }: { rows: PromotionHistoryRow[] }) {
  const titleId = useId();
  return (
    <Card aria-labelledby={titleId}>
      <CardHeader title="Promotion History" titleId={titleId} />
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={rows}
        firstSerial={1}
        serialLabel={null}
        tableClassName="min-w-[640px]"
      />
    </Card>
  );
}
