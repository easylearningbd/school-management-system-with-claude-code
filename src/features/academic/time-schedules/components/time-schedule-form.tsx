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
import { recordMessages } from "@/lib/record";
import { TIME_SCHEDULE_NOUNS } from "../../entities";
import { TIME_SCHEDULE_TYPES, TYPE_LABEL } from "../rules";
import {
  timeScheduleSchema,
  type TimeScheduleInput,
  type TimeScheduleRow,
  type TimeScheduleValues,
} from "../schemas";

// The left card of A-12 Time Schedule (Time Schedule.png): Type, Status,
// Start Time, End Time. The schema is the one the server action runs again.

type TimeScheduleFormProps = {
  /** The slot open for editing, or null for the Add form. */
  editing: TimeScheduleRow | null;
  onCreate: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the slot is gone. */
  onExitEdit: () => void;
};

const BLANK: TimeScheduleInput = {
  type: "CLASS",
  status: "ACTIVE",
  startTime: "",
  endTime: "",
};
const FIELDS = ["type", "status", "startTime", "endTime"] as const;

export function TimeScheduleForm({
  editing,
  onCreate,
  onUpdate,
  onExitEdit,
}: TimeScheduleFormProps) {
  const m = recordMessages(TIME_SCHEDULE_NOUNS);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<TimeScheduleInput, unknown, TimeScheduleValues>({
    resolver: zodResolver(timeScheduleSchema),
    defaultValues: editing
      ? {
          type: editing.type,
          status: editing.status,
          startTime: editing.startTime,
          endTime: editing.endTime,
        }
      : BLANK,
  });

  // The form is re-created for each slot, so this runs once per Edit click.
  // Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("type");
  }, [editing, setFocus]);

  async function save(values: TimeScheduleValues): Promise<void> {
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
          setFocus("type");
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
      <FormField id="type" label="Type" required error={errors.type?.message}>
        {(field) => (
          <Select {...field} {...register("type")}>
            {TIME_SCHEDULE_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABEL[type]}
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
      <FormField
        id="startTime"
        label="Start Time"
        required
        error={errors.startTime?.message}
      >
        {(field) => (
          // The browser's own time picker, shown in the user's clock style;
          // its value is always 24-hour "HH:MM" (or empty).
          <TextInput {...field} {...register("startTime")} type="time" />
        )}
      </FormField>
      <FormField
        id="endTime"
        label="End Time"
        required
        error={errors.endTime?.message}
      >
        {(field) => (
          <TextInput {...field} {...register("endTime")} type="time" />
        )}
      </FormField>
    </RecordFormCard>
  );
}
