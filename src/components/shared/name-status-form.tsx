"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { useForm } from "react-hook-form";
import { Card, CardHeader } from "@/components/shared/card";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import {
  nameStatusMessages,
  nameStatusSchema,
  RECORD_STATUSES,
  STATUS_LABEL,
  type NameStatusInput,
  type NameStatusNouns,
  type NameStatusRow,
  type NameStatusValues,
} from "@/lib/name-status";

// The left card of a two-panel setup page: "Add Class" (Class.png), or
// "Edit Class" with Cancel and Update once a row's pencil is clicked (no
// design; fees-groups-edit-state.html shows the same idea). The schema is the
// one the server action runs again.

export type SaveRecord = (
  values: NameStatusValues,
) => Promise<ActionResult<{ id: number }>>;

type NameStatusFormProps = {
  nouns: NameStatusNouns;
  /** The record open for editing, or null for the Add form. */
  editing: NameStatusRow | null;
  onCreate: SaveRecord;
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
  const titleId = useId();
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
  // Enter in the Name field submits even while the button is disabled; this
  // keeps a second request from starting before the first one answers.
  const saving = useRef(false);

  // The form is re-created for each record (see its key), so this runs once
  // per Edit click. Focusing also scrolls the form into view on phones.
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
          reset(BLANK);
          setFocus("name");
        }
        return;
      }
      const field = FIELDS.find((name) => result.fieldErrors?.[name]);
      if (field) {
        for (const name of FIELDS) {
          const message = result.fieldErrors?.[name];
          if (message) {
            setError(name, { message }, { shouldFocus: name === field });
          }
        }
        return;
      }
      toast.error(result.error);
      if (result.code === "NOT_FOUND") onExitEdit();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  return (
    <Card>
      <CardHeader
        titleId={titleId}
        title={editing ? m.editTitle : m.addTitle}
      />
      <form
        noValidate
        onSubmit={(event) => {
          if (saving.current) {
            event.preventDefault();
            return;
          }
          saving.current = true;
          void handleSubmit(save)(event).finally(() => {
            saving.current = false;
          });
        }}
        aria-labelledby={titleId}
        className="flex flex-col gap-4 p-6"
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
              {RECORD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          {editing ? (
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onExitEdit}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="submit"
            icon={<Icon icon={SquareCheckBig} size={16} />}
            loading={isSubmitting}
            loadingText={editing ? "Updating…" : "Submitting…"}
          >
            {editing ? "Update" : "Submit"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
