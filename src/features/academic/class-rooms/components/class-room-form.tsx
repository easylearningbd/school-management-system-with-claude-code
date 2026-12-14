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
import { CLASS_ROOM_NOUNS } from "../../entities";
import {
  classRoomSchema,
  type ClassRoomInput,
  type ClassRoomRow,
  type ClassRoomValues,
} from "../schemas";

// The left card of A-13 Class Room (Class Room.png): Room No, Capacity,
// Status. The schema is the one the server action runs again.

type ClassRoomFormProps = {
  /** The room open for editing, or null for the Add form. */
  editing: ClassRoomRow | null;
  onCreate: (input: unknown) => Promise<ActionResult<{ id: number }>>;
  onUpdate: (
    id: unknown,
    input: unknown,
  ) => Promise<ActionResult<{ id: number }>>;
  /** Back to the Add form: after an update, on Cancel, or when the room is gone. */
  onExitEdit: () => void;
};

const BLANK: ClassRoomInput = { roomNo: "", capacity: "", status: "ACTIVE" };
const FIELDS = ["roomNo", "capacity", "status"] as const;

export function ClassRoomForm({
  editing,
  onCreate,
  onUpdate,
  onExitEdit,
}: ClassRoomFormProps) {
  const m = recordMessages(CLASS_ROOM_NOUNS);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ClassRoomInput, unknown, ClassRoomValues>({
    resolver: zodResolver(classRoomSchema),
    defaultValues: editing
      ? {
          roomNo: editing.roomNo,
          capacity: String(editing.capacity),
          status: editing.status,
        }
      : BLANK,
  });

  // The form is re-created for each room, so this runs once per Edit click.
  // Focusing also scrolls the form into view on phones.
  useEffect(() => {
    if (editing) setFocus("roomNo");
  }, [editing, setFocus]);

  async function save(values: ClassRoomValues): Promise<void> {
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
          setFocus("roomNo");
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
      <FormField
        id="roomNo"
        label="Room No"
        required
        error={errors.roomNo?.message}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register("roomNo")}
            autoComplete="off"
            placeholder="Enter Room No"
          />
        )}
      </FormField>
      <FormField
        id="capacity"
        label="Capacity"
        required
        error={errors.capacity?.message}
      >
        {(field) => (
          // Text with a number keypad, not type="number": a number field
          // drops what isn't a number, so "abc" or "1.5" would reach the
          // schema as "" and get the wrong message.
          <TextInput
            {...field}
            {...register("capacity")}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Enter Capacity"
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
