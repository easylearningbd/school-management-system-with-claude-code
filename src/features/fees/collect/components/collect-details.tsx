"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Card, CardHeader } from "@/components/shared/card";
import type { DataTableColumn } from "@/components/shared/data-table";
import { RecordTable } from "@/components/shared/record-table";
import { SearchBox } from "@/components/shared/search-box";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ListPage } from "@/lib/pagination";
import { FEES_PATH } from "../../entities";
import {
  STUDENT_FEE_STATUS_LABEL,
  STUDENT_FEE_STATUS_TONE,
} from "../../student-fees/rules";
import { revertFeePayment } from "../actions";
import type { CollectFeeRow, CollectStudentCard } from "../queries";
import { FEES_COLLECT_MESSAGES as M } from "../rules";
import { CollectDialog } from "./collect-dialog";

// Fees Collect Details 2.png: "+ Collect" (once a fee is ticked), the
// student's card, and their fees in the working session with a checkbox on
// each unpaid one and Revert on each paid one. The page mounts this anew
// for each URL, so changing the page or the search clears the ticks.

const MONEY = "text-right whitespace-nowrap";

function columns(
  onRevert: (row: CollectFeeRow) => void,
): DataTableColumn<CollectFeeRow>[] {
  return [
    {
      key: "group",
      header: "Group",
      className: "min-w-24 break-words",
      cell: (row) => row.group,
    },
    {
      key: "type",
      header: "Type",
      rowHeader: true,
      className: "min-w-24 font-normal break-words",
      cell: (row) => row.type,
    },
    {
      key: "dueDate",
      header: "Due Date",
      // "10 Jan / 2026" on two lines, as designed, so every column fits.
      className: "min-w-24",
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
      cell: (row) => <Badge tone="neutral">{row.fineType}</Badge>,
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
    {
      key: "action",
      header: "Action",
      className: "w-20",
      cell: (row) =>
        row.paymentId !== null ? (
          <IconButton
            label={`Revert the payment for ${row.type}`}
            tone="danger"
            icon={<Icon icon={Trash2} size={16} />}
            onClick={() => onRevert(row)}
          />
        ) : null,
    },
  ];
}

export function CollectDetails({
  student,
  list,
}: {
  student: CollectStudentCard;
  list: ListPage<CollectFeeRow>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [paying, setPaying] = useState(false);
  const [reverting, setReverting] = useState<CollectFeeRow | null>(null);
  const [revertBusy, setRevertBusy] = useState(false);

  // Only fees still on the page and unpaid count (a refresh may change them).
  const ticked = list.rows
    .filter((row) => row.collectable && selected.has(row.id))
    .map((row) => row.id);

  function reload(): void {
    setSelected(new Set());
    setPaying(false);
    router.refresh();
  }

  async function revert(): Promise<void> {
    if (!reverting?.paymentId) return;
    setRevertBusy(true);
    try {
      const result = await revertFeePayment(reverting.paymentId);
      if (result.ok) {
        toast.success(M.reverted);
      } else {
        toast.error(result.error);
        if (result.code !== "NOT_FOUND") return;
      }
      setReverting(null);
      reload();
    } catch {
      toast.error(M.revertFailed);
    } finally {
      setRevertBusy(false);
    }
  }

  const facts: [string, string][] = [
    ["Admission No", student.admissionNo],
    ["Class", student.className],
    ["Roll No", student.rollNo],
    ["Guardian Name", student.guardianName],
    ["Student Name", student.name],
    ["Section", student.sectionName],
    ["Date Of Birth", student.dateOfBirth],
    ["Mobile Number", student.mobile],
  ];

  return (
    <>
      <PageHeader
        title="Fees Collect"
        breadcrumb={[
          { label: "Home", href: DASHBOARD_PATH.admin },
          { label: "Fees Collect", href: FEES_PATH.collect },
          { label: "Details" },
        ]}
        actions={
          <Button
            icon={<Icon icon={Plus} size={16} />}
            disabled={ticked.length === 0}
            title={ticked.length === 0 ? M.selectFees : undefined}
            onClick={() => setPaying(true)}
          >
            Collect
          </Button>
        }
      />
      <Card>
        <CardHeader title="Fees Collect" />
        <dl className="grid gap-x-6 gap-y-5 px-6 pt-5 pb-6 sm:grid-cols-2 xl:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="flex min-w-0 flex-col gap-1">
              <dt className="text-sm font-medium text-heading">{label}</dt>
              <dd className="wrap-anywhere text-muted-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <RecordTable
        title="Fees Details"
        list={list}
        columns={columns(setReverting)}
        serialLabel={null}
        tableClassName="min-w-275"
        dense
        headerAction={
          <SearchBox
            label="Search fees by group or type"
            placeholder="Search"
          />
        }
        selection={{
          selected,
          onChange: setSelected,
          rowLabel: (row) => `Select ${row.type}`,
          allLabel: "Select all unpaid fees on this page",
          allText: "All",
          isSelectable: (row) => row.collectable,
        }}
      />
      <CollectDialog
        open={paying}
        studentId={student.id}
        feeIds={ticked}
        onClose={() => setPaying(false)}
        onCollected={reload}
        onGone={reload}
      />
      <ConfirmDialog
        open={reverting !== null}
        title="Revert payment"
        description={
          reverting
            ? [
                `${M.confirmRevert(reverting.paymentTotalCents ?? 0, reverting.type)} ${M.revertDetail}`,
              ]
            : []
        }
        confirmLabel="Revert"
        busyLabel="Reverting…"
        busy={revertBusy}
        onConfirm={() => void revert()}
        onClose={() => setReverting(null)}
      />
    </>
  );
}
