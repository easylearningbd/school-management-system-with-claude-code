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
import { nameStatusMessages } from "@/lib/name-status";
import { DEPARTMENT_NOUNS } from "../../entities";
import {
  departmentSchema,
  type DepartmentInput,
  type DepartmentRow,
  type DepartmentValues,
  type ManagerChoice,
} from "../schemas";

// The left card of A-49 Department (Staff Department 2.png): Name, Status
// and Select Manager (optional). The schema is the one the server action
// runs again.

type DepartmentFormProps = {
  /** The department open for editing, or null for the Add form. */
  editing: DepartmentRow | null;
  managers: readonly ManagerChoice[];
  onCreate: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the row is gone. */
  onExitEdit: () => void;
};

const BLANK: DepartmentInput = {
  name: "",
  status: "ACTIVE",
  managerUserId: "",
};
const FIELDS = ["name", "status", "managerUserId"] as const;

export function DepartmentForm({
  editing,
  managers,
  onCreate,
  onUpdate,
  onExitEdit,
}: DepartmentFormProps) {
  const m = nameStatusMessages(DEPARTMENT_NOUNS);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<DepartmentInput, unknown, DepartmentValues>({
    resolver: zodResolver(departmentSchema),
    defaultValues: editing
      ? {
          name: editing.name,
          status: editing.status,
          managerUserId: editing.managerUserId ?? "",
        }
      : BLANK,
  });

  // The form is re-created for each department, so this runs once per Edit
  // click. Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("name");
  }, [editing, setFocus]);

  async function save(values: DepartmentValues): Promise<void> {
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
        id="managerUserId"
        label="Select Manager"
        error={errors.managerUserId?.message}
      >
        {(field) => (
          <Select {...field} {...register("managerUserId")}>
            <option value="">Select One</option>
            {managers
              // An inactive staff member stays only where they manage now.
              .filter(
                (manager) =>
                  !manager.inactive || manager.id === editing?.managerUserId,
              )
              .map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.label}
                </option>
              ))}
          </Select>
        )}
      </FormField>
    </RecordFormCard>
  );
}
