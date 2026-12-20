"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { RecordFormCard } from "@/components/shared/record-form-card";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import { nameStatusMessages } from "@/lib/name-status";
import { FEES_GROUP_NOUNS } from "../../entities";
import { FEES_DESCRIPTION_MAX } from "../../rules";
import {
  feesGroupSchema,
  type FeesGroupInput,
  type FeesGroupRow,
  type FeesGroupValues,
} from "../schemas";

// The left card of A-43 Fees Group (Fees Group 2.png): Name, Status,
// Description, then Online Admission Fees ☐ Yes. The schema is the one the
// server action runs again.

type FeesGroupFormProps = {
  /** The fees group open for editing, or null for the Add form. */
  editing: FeesGroupRow | null;
  onCreate: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the row is gone. */
  onExitEdit: () => void;
};

const BLANK: FeesGroupInput = {
  name: "",
  status: "ACTIVE",
  description: "",
  isOnlineAdmissionFee: false,
};
const FIELDS = [
  "name",
  "status",
  "description",
  "isOnlineAdmissionFee",
] as const;

export function FeesGroupForm({
  editing,
  onCreate,
  onUpdate,
  onExitEdit,
}: FeesGroupFormProps) {
  const m = nameStatusMessages(FEES_GROUP_NOUNS);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FeesGroupInput, unknown, FeesGroupValues>({
    resolver: zodResolver(feesGroupSchema),
    defaultValues: editing
      ? {
          name: editing.name,
          status: editing.status,
          description: editing.description ?? "",
          isOnlineAdmissionFee: editing.isOnlineAdmissionFee,
        }
      : BLANK,
  });

  // The form is re-created for each fees group, so this runs once per Edit
  // click. Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("name");
  }, [editing, setFocus]);

  async function save(values: FeesGroupValues): Promise<void> {
    try {
      const result = editing
        ? await onUpdate(editing.id, values)
        : await onCreate(values);
      if (result.ok) {
        toast.success(editing ? m.updated : m.created);
        if (editing) {
          onExitEdit();
        } else {
          // keepFieldsRef: a plain reset() forgets the fields' elements
          // until the next render, so setFocus() would find nothing.
          reset(BLANK, { keepFieldsRef: true });
          setFocus("name");
        }
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
      toast.error(result.error);
      if (result.code === "NOT_FOUND") onExitEdit();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(save));

  return (
    <RecordFormCard
      title={editing ? m.editTitle : m.addTitle}
      editing={editing !== null}
      saving={isSubmitting}
      onSubmit={onSubmit}
      onCancel={onExitEdit}
    >
      <FormField id="name" label="Name" required error={errors.name?.message}>
        {(field) => (
          <TextInput
            {...field}
            {...register("name")}
            autoComplete="off"
            placeholder="Enter Name"
          />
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
      <FormField
        id="description"
        label="Description"
        error={errors.description?.message}
      >
        {(field) => (
          <TextArea
            {...field}
            {...register("description")}
            maxLength={FEES_DESCRIPTION_MAX}
            placeholder="Enter Description"
          />
        )}
      </FormField>
      <FormFieldset
        id="isOnlineAdmissionFee"
        legend="Online Admission Fees"
        error={errors.isOnlineAdmissionFee?.message}
      >
        <Checkbox
          id="isOnlineAdmissionFee"
          label="Yes"
          {...register("isOnlineAdmissionFee")}
        />
      </FormFieldset>
    </RecordFormCard>
  );
}
