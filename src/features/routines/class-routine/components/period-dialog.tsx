"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { createPeriod, deletePeriod, updatePeriod } from "../actions";
import type {
  BusyRoom,
  RoutinePeriod,
  RoutineRoom,
  RoutineSlot,
  RoutineSubject,
} from "../queries";
import {
  CLASS_ROUTINE_MESSAGES as M,
  DAY_LABEL,
  type WeekdayValue,
} from "../rules";
import {
  periodChangeSchema,
  type PeriodChangeInput,
  type PeriodChangeValues,
} from "../schemas";

// The calendar's period modal (T-04, A-14): Add from an empty cell, Edit
// from a card. Day and Time come from the cell; the teacher comes from the
// subject's Subject Assign row (OQ-18) and can't be changed here; an empty
// Room No auto-assigns the first free room. Errors stay in the modal, which
// stays open until the save works.

export type PeriodTarget = {
  day: WeekdayValue;
  slot: RoutineSlot;
  /** null: a new period in an empty cell. */
  period: RoutinePeriod | null;
};

type PeriodDialogProps = {
  open: boolean;
  target: PeriodTarget;
  classId: number;
  sectionId: number;
  shiftId: number | null;
  subjects: readonly RoutineSubject[];
  rooms: readonly RoutineRoom[];
  busy: readonly BusyRoom[];
  onClose: () => void;
  /** Saved or deleted: the toast's words. */
  onDone: (message: string) => void;
  /** The period was deleted meanwhile (another user). */
  onGone: (message: string) => void;
};

/** Server messages the modal shows under a field; the rest go in the alert. */
const SHOWN_FIELDS = [
  "subjectId",
  "teacherId",
  "classRoomId",
  "timeScheduleId",
  "day",
] as const;
type ShownField = (typeof SHOWN_FIELDS)[number];

export function PeriodDialog({
  open,
  target,
  classId,
  sectionId,
  shiftId,
  subjects,
  rooms,
  busy,
  onClose,
  onDone,
  onGone,
}: PeriodDialogProps) {
  const formId = useId();
  const { day, slot, period } = target;
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const form = useForm<PeriodChangeInput, unknown, PeriodChangeValues>({
    resolver: zodResolver(periodChangeSchema),
    defaultValues: {
      subjectId: period ? String(period.subjectId) : "",
      classRoomId: period ? String(period.classRoomId) : "",
    },
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;
  const subjectValue = String(useWatch({ control, name: "subjectId" }) ?? "");

  // An inactive subject stays only on the period that has it (BR-G2).
  const subjectChoices = subjects.filter(
    (subject) => !subject.inactive || subject.id === period?.subjectId,
  );
  const chosenSubject = subjectChoices.find(
    (subject) => String(subject.id) === subjectValue,
  );
  const roomChoices = rooms.filter(
    (room) => room.active || room.id === period?.classRoomId,
  );
  // Rooms other class-sections (or this one) use at this day and slot.
  const inUse = new Set(
    busy
      .filter(
        (entry) =>
          entry.day === day &&
          entry.timeScheduleId === slot.id &&
          entry.periodId !== period?.id,
      )
      .map((entry) => entry.classRoomId),
  );

  const saving = isSubmitting || deleting;
  const errorOf = (field: ShownField): string | undefined => {
    const own =
      field === "subjectId" || field === "classRoomId"
        ? errors[field]?.message
        : undefined;
    return own ?? serverErrors[field];
  };
  const teacherError =
    errorOf("teacherId") ??
    (chosenSubject?.teacherInactive
      ? M.teacherInactive(chosenSubject.teacherName)
      : undefined);

  /** A changed field drops the server's old message about it. */
  function clearServerErrors(...fields: ShownField[]): void {
    setServerErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([key]) => !fields.some((field) => field === key),
        ),
      ),
    );
  }

  function close(): void {
    if (!saving) onClose();
  }

  function refused(result: Extract<ActionResult, { ok: false }>): void {
    if (result.code === "NOT_FOUND") {
      onGone(result.error);
      return;
    }
    const fieldErrors = result.fieldErrors ?? {};
    setServerErrors(fieldErrors);
    const shown = SHOWN_FIELDS.some((field) => fieldErrors[field]);
    setFormError(shown ? null : result.error);
  }

  const submit = useSingleSubmit(
    handleSubmit(async (values) => {
      setServerErrors({});
      setFormError(null);
      try {
        const result = period
          ? await updatePeriod(period.id, values)
          : await createPeriod({
              ...values,
              classId,
              sectionId,
              shiftId,
              day,
              timeScheduleId: slot.id,
            });
        if (result.ok) onDone(period ? M.updated : M.added);
        else refused(result);
      } catch {
        // The request itself failed (offline, server down).
        setFormError(M.saveFailed);
      }
    }),
  );

  async function remove(): Promise<void> {
    if (!period) return;
    setDeleting(true);
    try {
      const result = await deletePeriod(period.id);
      setConfirming(false);
      if (result.ok) onDone(M.deleted);
      else refused(result);
    } catch {
      setConfirming(false);
      setFormError(M.deleteFailed);
    } finally {
      setDeleting(false);
    }
  }

  const fieldId = (name: string) => `${formId}-${name}`;

  return (
    <>
      <Dialog
        open={open}
        title={period ? "Edit" : "Add"}
        description={M.modalSubtitle}
        onClose={close}
        className="w-[560px]"
        footer={
          <>
            {period ? (
              <Button
                variant="danger"
                className="mr-auto"
                icon={<Icon icon={Trash2} size={16} />}
                disabled={saving}
                onClick={() => setConfirming(true)}
              >
                Delete
              </Button>
            ) : null}
            <Button variant="outline" disabled={saving} onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              loading={isSubmitting}
              loadingText="Saving…"
              disabled={deleting}
            >
              Submit
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={submit}
          className="flex flex-col gap-4 border-t border-border px-6 py-5"
        >
          {formError ? <Alert tone="danger" title={formError} /> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id={fieldId("day")} label="Day" error={errorOf("day")}>
              {(control) => (
                <TextInput {...control} value={DAY_LABEL[day]} disabled />
              )}
            </FormField>
            <FormField
              id={fieldId("time")}
              label="Time"
              error={errorOf("timeScheduleId")}
            >
              {(control) => (
                <TextInput {...control} value={slot.label} disabled />
              )}
            </FormField>
            <FormField
              id={fieldId("subject")}
              label="Subject"
              required
              error={errorOf("subjectId")}
              hint={subjectChoices.length === 0 ? M.noSubjectsHint : undefined}
            >
              {(control) => (
                <Select
                  {...control}
                  {...register("subjectId", {
                    onChange: () => clearServerErrors("subjectId", "teacherId"),
                  })}
                  disabled={saving || subjectChoices.length === 0}
                >
                  <option value="">Select Subject</option>
                  {subjectChoices.map((subject) => (
                    <option key={subject.id} value={String(subject.id)}>
                      {subject.name}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              id={fieldId("teacher")}
              label="Teacher"
              error={teacherError}
            >
              {(control) => (
                <TextInput
                  {...control}
                  value={chosenSubject?.teacherName ?? ""}
                  placeholder="From Subject Assign"
                  disabled
                />
              )}
            </FormField>
            <div className="sm:col-span-2">
              <FormField
                id={fieldId("room")}
                label="Room No"
                error={errorOf("classRoomId")}
                hint={M.autoRoomHint}
              >
                {(control) => (
                  <Select
                    {...control}
                    {...register("classRoomId", {
                      onChange: () => clearServerErrors("classRoomId"),
                    })}
                    disabled={saving}
                  >
                    <option value="">Auto-assign</option>
                    {roomChoices.map((room) => {
                      const taken = inUse.has(room.id);
                      return (
                        <option
                          key={room.id}
                          value={String(room.id)}
                          disabled={taken}
                        >
                          {taken
                            ? `${room.roomNo} (in use)`
                            : room.active
                              ? room.roomNo
                              : `${room.roomNo} (inactive)`}
                        </option>
                      );
                    })}
                  </Select>
                )}
              </FormField>
            </div>
          </div>
        </form>
      </Dialog>
      {period ? (
        <ConfirmDialog
          open={confirming}
          title={M.confirmDelete(period.subjectName, day, slot)}
          description={["This cannot be undone."]}
          confirmLabel="Delete"
          busy={deleting}
          onConfirm={() => void remove()}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}
