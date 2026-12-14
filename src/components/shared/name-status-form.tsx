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
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import {
  nameStatusMessages,
  nameStatusSchema,
  type NameStatusInput,
  type NameStatusRow,
  type NameStatusValues,
} from "@/lib/name-status";
import type { RecordNouns } from "@/lib/record";

// The left card of a name + status page (Class.png): Name and Status. The
// schema is the one the server action runs again.

type NameStatusFormProps = {
  nouns: RecordNouns;
  /** The record open for editing, or null for the Add form. */
  editing: NameStatusRow | null;
  onCreate: (values: NameStatusValues) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: number,
    values: NameStatusValues,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the record is gone. */
  onExitEdit: () => void;
};

const BLANK: NameStatusInput = { name: "", status: "ACTIVE" };
const FIELDS = ["name", "status"] as const;

export function NameStatusForm({
  nouns,
  editing,
  onCreate,
  onUpdate,
  onExitEdit,
}: NameStatusFormProps) {
  const m = nameStatusMessages(nouns);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<NameStatusInput, unknown, NameStatusValues>({
    resolver: zodResolver(nameStatusSchema),
    defaultValues: editing
      ? { name: editing.name, status: editing.status }
      : BLANK,
  });

  // The form is re-created for each record, so this runs once per Edit
  // click. Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("name");
  }, [editing, setFocus]);

  async function save(values: NameStatusValues): Promise<void> {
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
    </RecordFormCard>
  );
}
