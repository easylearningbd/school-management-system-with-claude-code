"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog } from "@/components/ui/dialog";
import { Radio } from "@/components/ui/radio";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import type { ActionResult } from "@/lib/action-result";
import { todayAtSchool } from "@/lib/format";
import {
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
} from "../../student-fees/rules";
import { collectFees, previewFeesCollection } from "../actions";
import {
  FEES_COLLECT_MESSAGES as M,
  REFERENCE_LABEL,
  REFERENCE_MAX,
} from "../rules";
import {
  type CollectionPreview,
  type CollectionPreviewLine,
  paymentFormSchema,
  type PaymentFormOutput,
  type PaymentFormValues,
} from "../schemas";

// The payment modal of Fees Collect (Fees Collect Pay 2.png): Payment Date
// (the design's "Due Date" label is a slip: it is the day of the payment),
// Payment Method, and the Transaction ID or Cheque No for those methods.
// The table is the server's: it works out each ticked fee's fine for the
// payment date (BR-F2) whenever the date changes. Pay sends the total it
// showed; if the server's differs, nothing is saved and the table reloads.

type CollectDialogProps = {
  open: boolean;
  studentId: number;
  feeIds: readonly number[];
  onClose: () => void;
  /** Paid: the page clears the ticks and reloads its fees. */
  onCollected: () => void;
  /** The fees can't be paid any more: the same, without a payment. */
  onGone: () => void;
};

export function CollectDialog(props: CollectDialogProps) {
  const formId = useId();
  const [busy, setBusy] = useState({ loading: true, sending: false });
  return (
    <Dialog
      open={props.open}
      title="Fees Collect"
      onClose={() => {
        if (!busy.sending) props.onClose();
      }}
      className="w-[960px]"
      footer={
        <>
          <Button
            variant="outline"
            onClick={props.onClose}
            disabled={busy.sending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={busy.sending}
            loadingText="Paying…"
            disabled={busy.loading}
          >
            Pay
          </Button>
        </>
      }
    >
      {props.open ? (
        // Each opening starts afresh: today, Cash, the ticked fees.
        <PaymentForm {...props} formId={formId} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

type Loaded = {
  /** The date (and reload) the lines are for. */
  key: string;
  result: ActionResult<CollectionPreview>;
};

function PaymentForm({
  formId,
  studentId,
  feeIds,
  onCollected,
  onGone,
  onBusy,
}: CollectDialogProps & {
  formId: string;
  onBusy: (busy: { loading: boolean; sending: boolean }) => void;
}) {
  const [today] = useState(() => todayAtSchool());
  const [resolver] = useState(() => zodResolver(paymentFormSchema(today)));
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PaymentFormValues, unknown, PaymentFormOutput>({
    resolver,
    mode: "onChange",
    defaultValues: { paymentDate: today, method: "CASH", referenceNo: "" },
  });
  const [paymentDate, method] = useWatch({
    control,
    name: ["paymentDate", "method"],
  });
  const date = paymentDate.trim();
  const dateOk = isCalendarDate(date) && date <= today;
  const [reloads, setReloads] = useState(0);
  const key = `${date}#${reloads}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [sending, setSending] = useState(false);
  // A second click before React re-renders must not send a second Pay.
  const sendingRef = useRef(false);

  useEffect(() => {
    if (!dateOk) return;
    let live = true;
    previewFeesCollection({
      studentId,
      studentFeeIds: feeIds,
      paymentDate: date,
    })
      .catch((): ActionResult<CollectionPreview> => ({
        ok: false,
        error: M.loadFailed,
      }))
      .then((result) => {
        if (live) setLoaded({ key, result });
      });
    return () => {
      live = false;
    };
  }, [dateOk, date, key, studentId, feeIds]);

  const current = dateOk && loaded?.key === key ? loaded.result : null;
  const preview = current?.ok ? (current.data ?? null) : null;
  const loading = dateOk && current === null;

  useEffect(() => {
    onBusy({ loading: preview === null, sending });
  }, [onBusy, preview, sending]);

  async function pay(values: PaymentFormOutput): Promise<void> {
    if (!preview || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      const result = await collectFees({
        studentId,
        studentFeeIds: feeIds,
        paymentDate: values.paymentDate,
        method: values.method,
        // The action checks the form again: no reference for cash is "".
        referenceNo: values.referenceNo ?? "",
        expectedTotalCents: preview.totalCents,
      });
      if (result.ok) {
        const saved = result.data ?? { totalCents: 0, count: 0 };
        toast.success(M.collected(saved.totalCents, saved.count));
        onCollected();
        return;
      }
      toast.error(result.error);
      for (const name of ["paymentDate", "method", "referenceNo"] as const) {
        const message = result.fieldErrors?.[name];
        if (message) setError(name, { message });
      }
      if (result.code === "STALE") setReloads((count) => count + 1);
      if (result.code === "NOT_FOUND") onGone();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.collectFailed);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const referenceLabel = REFERENCE_LABEL[method];

  return (
    <form
      id={formId}
      noValidate
      // handleSubmit is called on submit, not while rendering: pay reads a ref.
      onSubmit={(event) => void handleSubmit(pay)(event)}
      className="flex flex-col gap-6 px-6 pt-2 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <FormField
            id="paymentDate"
            label="Payment Date"
            required
            error={errors.paymentDate?.message}
          >
            {(field) => (
              <DateInput
                {...field}
                {...register("paymentDate")}
                max={today}
                disabled={sending}
              />
            )}
          </FormField>
          {referenceLabel ? (
            <FormField
              id="referenceNo"
              label={referenceLabel}
              required
              error={errors.referenceNo?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
                  {...register("referenceNo")}
                  placeholder={referenceLabel}
                  maxLength={REFERENCE_MAX}
                  autoComplete="off"
                  disabled={sending}
                />
              )}
            </FormField>
          ) : null}
        </div>
        <FormFieldset
          id="method"
          legend="Payment Method"
          layout="column"
          error={errors.method?.message}
        >
          {PAYMENT_METHODS.map((value) => (
            <Radio
              key={value}
              value={value}
              label={PAYMENT_METHOD_LABEL[value]}
              disabled={sending}
              {...register("method")}
            />
          ))}
        </FormFieldset>
      </div>
      <PreviewTable
        loading={loading}
        preview={preview}
        error={dateOk && current && !current.ok ? current.error : null}
        onRetry={() => setReloads((count) => count + 1)}
      />
    </form>
  );
}

const MONEY = "text-right whitespace-nowrap";

const COLUMNS: readonly DataTableColumn<CollectionPreviewLine>[] = [
  {
    key: "group",
    header: "Group",
    className: "wrap-anywhere",
    cell: (line) => line.group,
  },
  {
    key: "type",
    header: "Type",
    rowHeader: true,
    className: "font-normal wrap-anywhere",
    cell: (line) => line.type,
  },
  {
    key: "dueDate",
    header: "Due Date",
    className: "whitespace-nowrap",
    cell: (line) => line.dueDate,
  },
  {
    key: "amount",
    header: "Amount ($)",
    className: MONEY,
    cell: (line) => line.amount,
  },
  {
    key: "discount",
    header: "Discount ($)",
    className: MONEY,
    cell: (line) => line.discount,
  },
  { key: "tax", header: "Tax ($)", className: MONEY, cell: (line) => line.tax },
  {
    key: "fine",
    header: "Fine ($)",
    className: MONEY,
    cell: (line) => line.fine,
  },
  {
    key: "total",
    header: "Total ($)",
    className: MONEY,
    cell: (line) => line.total,
  },
];

function PreviewTable({
  loading,
  preview,
  error,
  onRetry,
}: {
  loading: boolean;
  preview: CollectionPreview | null;
  error: string | null;
  onRetry: () => void;
}) {
  const titleId = useId();
  if (error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert tone="danger" title={error} />
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }
  if (!preview || loading) {
    return (
      <p
        role="status"
        className="rounded-lg border border-border px-4 py-6 text-center text-sm text-muted-foreground"
      >
        {loading
          ? "Loading the fees…"
          : "Enter a valid Payment Date to see the amounts."}
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-border">
      <h3 id={titleId} className="sr-only">
        Fees to pay
      </h3>
      <DataTable
        labelledBy={titleId}
        columns={COLUMNS}
        rows={preview.lines}
        firstSerial={1}
        serialLabel={null}
        tableClassName="min-w-[760px]"
        foot={
          <tr>
            <th
              scope="row"
              colSpan={COLUMNS.length - 1}
              className="border-r border-border px-4 py-2.5 text-right font-semibold text-heading"
            >
              Total Payable
            </th>
            <td
              className="px-4 py-2.5 text-right font-semibold whitespace-nowrap text-heading tabular-nums"
              data-testid="total-payable"
            >
              {preview.total}
            </td>
          </tr>
        }
      />
    </div>
  );
}
