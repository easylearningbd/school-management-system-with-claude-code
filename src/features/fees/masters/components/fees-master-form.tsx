"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { FEES_MASTER_NOUNS, FEES_PATH } from "../../entities";
import {
  FEES_MASTER_MESSAGES as M,
  FINE_TYPE_LABEL,
  FINE_TYPES,
  liveFineAmount,
} from "../rules";
import {
  FEES_MASTER_FIELDS,
  feesMasterSchema,
  type FeesMasterForEdit,
  type FeesMasterFormOptions,
  type FeesMasterInput,
  type FeesMasterValues,
} from "../schemas";

// A-46 Fees Master add (Fees Master Add 2.png): one card titled "Fees
// Master", three columns: Fees Group | Fees Type | Due Date, then Amount ($)
// | Fine Type | Status; Cancel / Submit. The design's "Select Section" in
// Fees Type is fixed to "Select Fees Type" (PRD §10.3). Fine Type decides a
// third row (OQ-14): Percentage shows Percentage (%) and the Fine Amount it
// gives, worked out as the admin types; Fixed shows Fine Amount ($); None
// shows nothing. The edit page (no design) is the same form, filled in,
// with "Edit" in the breadcrumb and Update.

type FeesMasterFormProps = {
  /** The fees master being edited, or null on the add page. */
  master: FeesMasterForEdit | null;
  options: FeesMasterFormOptions;
  /** createFeesMaster, or updateFeesMaster bound to the master's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

const LIST = FEES_PATH.masters;
const TITLE = FEES_MASTER_NOUNS.title;

function defaultsOf(master: FeesMasterForEdit | null): FeesMasterInput {
  if (!master) {
    return {
      feesGroupId: "",
      feesTypeId: "",
      dueDate: "",
      amount: "",
      fineType: "NONE",
      finePercentage: "",
      fineAmount: "",
      status: "ACTIVE",
    };
  }
  return {
    feesGroupId: String(master.feesGroupId),
    feesTypeId: String(master.feesTypeId),
    dueDate: master.dueDate,
    amount: master.amount,
    fineType: master.fineType,
    finePercentage: master.finePercentage,
    fineAmount: master.fineAmount,
    status: master.status,
  };
}

export function FeesMasterForm({ master, options, save }: FeesMasterFormProps) {
  const m = recordMessages(FEES_MASTER_NOUNS);
  const router = useRouter();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FeesMasterInput, unknown, FeesMasterValues>({
    resolver: zodResolver(feesMasterSchema),
    defaultValues: defaultsOf(master),
  });
  const fineType = useWatch({ control, name: "fineType" });
  const amount = String(useWatch({ control, name: "amount" }) ?? "");
  const percent = String(useWatch({ control, name: "finePercentage" }) ?? "");
  // Students have fees of it: Group, Type and Amount keep their saved
  // values. They are left unregistered, as react-hook-form sends nothing
  // for a disabled field it knows; the saved values go with the rest.
  const locked = master?.assigned ?? false;
  const lockedHint = locked ? M.locked : undefined;
  function fieldProps(name: "feesGroupId" | "feesTypeId" | "amount") {
    return locked && master
      ? { value: String(master[name]), disabled: true }
      : register(name);
  }

  /** A new fine type starts without the values the old one used. */
  function clearFine(): void {
    setValue("finePercentage", "");
    setValue("fineAmount", "");
    clearErrors(["finePercentage", "fineAmount"]);
  }

  async function onValid(values: FeesMasterValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(master ? m.updated : m.created);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FEES_MASTER_FIELDS, setError)) {
        return;
      }
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(LIST);
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));

  return (
    <FormPage
      title={TITLE}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: TITLE, href: LIST },
        { label: master ? "Edit" : "Add New" },
      ]}
      cardTitle={TITLE}
      cancelHref={LIST}
      submitLabel={master ? "Update" : "Submit"}
      savingLabel={master ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        <FormField
          id="feesGroupId"
          label="Fees Group"
          required
          error={errors.feesGroupId?.message}
          hint={lockedHint}
        >
          {(field) => (
            <Select {...field} {...fieldProps("feesGroupId")}>
              <option value="">Select Fees Group</option>
              {options.groups.map((group) => (
                <option key={group.id} value={String(group.id)}>
                  {group.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="feesTypeId"
          label="Fees Type"
          required
          error={errors.feesTypeId?.message}
          hint={lockedHint}
        >
          {(field) => (
            <Select {...field} {...fieldProps("feesTypeId")}>
              <option value="">Select Fees Type</option>
              {options.types.map((type) => (
                <option key={type.id} value={String(type.id)}>
                  {type.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="dueDate"
          label="Due Date"
          required
          error={errors.dueDate?.message}
        >
          {(field) => (
            <DateInput
              {...field}
              {...register("dueDate")}
              placeholder="Enter Due Date"
            />
          )}
        </FormField>
        <FormField
          id="amount"
          label="Amount ($)"
          required
          error={errors.amount?.message}
          hint={lockedHint}
        >
          {(field) => (
            <TextInput
              {...field}
              {...fieldProps("amount")}
              autoComplete="off"
              inputMode="decimal"
              placeholder="Enter Amount"
            />
          )}
        </FormField>
        <FormField
          id="fineType"
          label="Fine Type"
          required
          error={errors.fineType?.message}
        >
          {(field) => (
            <Select
              {...field}
              {...register("fineType", { onChange: clearFine })}
            >
              {FINE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {FINE_TYPE_LABEL[type]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="status"
          label="Status"
          required
          error={errors.status?.message}
        >
          {(field) => (
            <Select {...field} {...register("status")}>
              <StatusOptions />
            </Select>
          )}
        </FormField>
        {fineType === "PERCENTAGE" ? (
          <>
            <FormField
              id="finePercentage"
              label="Percentage (%)"
              required
              error={errors.finePercentage?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
                  {...register("finePercentage")}
                  autoComplete="off"
                  inputMode="decimal"
                  placeholder="Enter Percentage"
                />
              )}
            </FormField>
            <FormField
              id="fineAmount"
              label="Fine Amount ($)"
              hint="Amount × Percentage ÷ 100, to the cent."
            >
              {(field) => (
                <TextInput
                  {...field}
                  value={liveFineAmount(amount, percent)}
                  readOnly
                  placeholder="—"
                />
              )}
            </FormField>
          </>
        ) : null}
        {fineType === "FIXED" ? (
          <FormField
            id="fineAmount"
            label="Fine Amount ($)"
            required
            error={errors.fineAmount?.message}
          >
            {(field) => (
              <TextInput
                {...field}
                {...register("fineAmount")}
                autoComplete="off"
                inputMode="decimal"
                placeholder="Enter Fine Amount"
              />
            )}
          </FormField>
        ) : null}
      </div>
    </FormPage>
  );
}
