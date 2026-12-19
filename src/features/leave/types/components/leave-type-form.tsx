"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { RecordFormCard } from "@/components/shared/record-form-card";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import { nameStatusMessages } from "@/lib/name-status";
import { LEAVE_TYPE_NOUNS } from "../../entities";
import { LEAVE_TYPE_DESCRIPTION_MAX } from "../rules";
import {
  leaveTypeSchema,
  type LeaveTypeInput,
  type LeaveTypeRow,
  type LeaveTypeValues,
} from "../schemas";

// The left card of A-40 Leave Type (Leave Type 2.png): Name, Status and
// Description. The schema is the one the server action runs again.

type LeaveTypeFormProps = {
  /** The leave type open for editing, or null for the Add form. */
  editing: LeaveTypeRow | null;
  onCreate: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the row is gone. */
  onExitEdit: () => void;
};

const BLANK: LeaveTypeInput = { name: "", status: "ACTIVE", description: "" };
const FIELDS = ["name", "status", "description"] as const;

export function LeaveTypeForm({
  editing,
  onCreate,
  onUpdate,
  onExitEdit,
}: LeaveTypeFormProps) {
  const m = nameStatusMessages(LEAVE_TYPE_NOUNS);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LeaveTypeInput, unknown, LeaveTypeValues>({
    resolver: zodResolver(leaveTypeSchema),
    defaultValues: editing
      ? {
          name: editing.name,
          status: editing.status,
          description: editing.description ?? "",
        }
      : BLANK,
  });

  // The form is re-created for each leave type, so this runs once per Edit
  // click. Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("name");
  }, [editing, setFocus]);

  async function save(values: LeaveTypeValues): Promise<void> {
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
            maxLength={LEAVE_TYPE_DESCRIPTION_MAX}
            placeholder="Enter Description"
          />
        )}
      </FormField>
    </RecordFormCard>
  );
}
