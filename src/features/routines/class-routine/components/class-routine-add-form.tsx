"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { FieldErrors } from "@/lib/action-result";
import { CLASS_ROUTINE_PATH, type RoutineEditorRole } from "../../entities";
import { createDayPeriods } from "../actions";
import { routineHref } from "../calendar";
import type {
  BusyRoom,
  RoutineRoom,
  RoutineSlot,
  RoutineSubject,
} from "../queries";
import { CLASS_ROUTINE_MESSAGES as M, DAY_LABEL, WEEKDAYS } from "../rules";
import {
  dayPeriodsSchema,
  rowField,
  type DayPeriodsInput,
  type DayPeriodsValues,
} from "../schemas";

// A-15 / T-05 Class Routine add (Class Routine add.png): Class, Section,
// Shift and Day, then "Add Subject Teacher Time Room" with a + that adds a
// row: Subject (the class-section's Subject Assign subjects), Teacher (from
// the subject, OQ-18; not editable), Time (a Class slot), Room (empty =
// auto-assign) and a trash. Saved all or nothing; each row's problem shows
// under that row. Then the calendar opens on this class-section and week.

type AddFormProps = {
  role: RoutineEditorRole;
  classes: readonly ClassSectionChoice[];
  shifts: readonly { id: number; label: string }[];
  slots: readonly RoutineSlot[];
  rooms: readonly RoutineRoom[];
  /** Each class-section's subjects, keyed "classId:sectionId". */
  subjects: Readonly<Record<string, RoutineSubject[]>>;
  busy: readonly BusyRoom[];
  /** From the calendar's filters (?class=&section=&shift=). */
  initial: {
    classId: number | null;
    sectionId: number | null;
    shiftId: number | null;
  };
};

const BLANK_ROW = { subjectId: "", timeScheduleId: "", classRoomId: "" };

type Field = Path<DayPeriodsInput>;
const ROW_INPUTS = ["subjectId", "timeScheduleId", "classRoomId"] as const;

export function ClassRoutineAddForm({
  role,
  classes,
  shifts,
  slots,
  rooms,
  subjects,
  busy,
  initial,
}: AddFormProps) {
  const router = useRouter();
  const rowsHeadingId = useId();
  const addRowRef = useRef<HTMLButtonElement>(null);
  const calendar = CLASS_ROUTINE_PATH[role];
  // Saved: the calendar is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  // Teacher messages from the server: the teacher isn't a form field.
  const [teacherErrors, setTeacherErrors] = useState<FieldErrors>({});

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<DayPeriodsInput, unknown, DayPeriodsValues>({
    resolver: zodResolver(dayPeriodsSchema),
    defaultValues: {
      classId: initial.classId === null ? "" : String(initial.classId),
      sectionId: initial.sectionId === null ? "" : String(initial.sectionId),
      shiftId: initial.shiftId === null ? "" : String(initial.shiftId),
      day: "",
      rows: [],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "rows" });
  const [classValue, sectionValue, dayValue, rows] = useWatch({
    control,
    name: ["classId", "sectionId", "day", "rows"],
  });
  const key =
    classValue && sectionValue
      ? `${String(classValue)}:${String(sectionValue)}`
      : null;
  const subjectChoices = key ? (subjects[key] ?? []) : [];
  const allSlotsUsed = fields.length >= slots.length;

  // Another class-section has other subjects: chosen ones no longer apply.
  const shownKey = useRef(key);
  useEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    getValues("rows").forEach((_, index) =>
      setValue(`rows.${index}.subjectId`, ""),
    );
    setTeacherErrors({});
  }, [key, getValues, setValue]);

  async function onValid(values: DayPeriodsValues): Promise<void> {
    setTeacherErrors({});
    try {
      const result = await createDayPeriods(values);
      if (result.ok) {
        toast.success(M.dayAdded(result.data?.count ?? values.rows.length));
        setLeaving(true);
        router.push(
          routineHref(calendar, {
            classId: values.classId,
            sectionId: values.sectionId,
            shiftId: values.shiftId,
          }),
        );
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.saveDayFailed);
    }
  }

  /** Puts the server's messages under their fields; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const fields: Field[] = ["classId", "sectionId", "shiftId", "day", "rows"];
    getValues("rows").forEach((_, index) =>
      ROW_INPUTS.forEach((name) => fields.push(`rows.${index}.${name}`)),
    );
    const teachers: FieldErrors = {};
    for (const [name, message] of Object.entries(fieldErrors)) {
      if (/^rows\.\d+\.teacherId$/.test(name)) teachers[name] = message;
    }
    setTeacherErrors(teachers);
    let focused = false;
    for (const name of fields) {
      const message = fieldErrors[name];
      if (!message) continue;
      setError(name, { message }, { shouldFocus: !focused });
      focused = true;
    }
    return focused || Object.keys(teachers).length > 0;
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const rowsError = errors.rows?.message ?? errors.rows?.root?.message;

  return (
    <FormPage
      title="Class Routine"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Class Routine", href: calendar },
        { label: "Add New" },
      ]}
      cardTitle="Class Routine"
      cancelHref={routineHref(calendar, initial)}
      submitLabel="Submit"
      savingLabel="Submitting…"
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
        />
        <FormField id="shiftId" label="Shift" error={errors.shiftId?.message}>
          {(field) => (
            <Select {...field} {...register("shiftId")}>
              <option value="">Select Shift</option>
              {shifts.map((shift) => (
                <option key={shift.id} value={String(shift.id)}>
                  {shift.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField id="day" label="Day" required error={errors.day?.message}>
          {(field) => (
            <Select {...field} {...register("day")}>
              <option value="">Select Day</option>
              {WEEKDAYS.map((day) => (
                <option key={day} value={day}>
                  {DAY_LABEL[day]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>

      <section aria-labelledby={rowsHeadingId} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h3
            id={rowsHeadingId}
            className="text-base font-semibold text-heading"
          >
            Add Subject Teacher Time Room
          </h3>
          <Button
            ref={addRowRef}
            type="button"
            size="lg"
            aria-label="Add a period"
            title="Add a period"
            disabled={allSlotsUsed}
            icon={<Icon icon={Plus} size={16} />}
            className="w-12 px-0"
            onClick={() => append(BLANK_ROW)}
          />
        </div>
        {rowsError ? (
          <p id="rows-error" role="alert" className="text-xs text-danger-text">
            {rowsError}
          </p>
        ) : null}
        {slots.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noSlots}</p>
        ) : null}
        {key && subjectChoices.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noSubjectsHint}</p>
        ) : null}

        <ul className="flex flex-col gap-4 md:pl-2">
          {fields.map((row, index) => {
            const id = (name: string) => `rows-${index}-${name}`;
            const rowErrors = errors.rows?.[index];
            const value = rows[index];
            const subject = subjectChoices.find(
              (choice) => String(choice.id) === String(value?.subjectId ?? ""),
            );
            const timeId = String(value?.timeScheduleId ?? "");
            // Rooms other class-sections use at this day and time.
            const inUse = new Set(
              busy
                .filter(
                  (entry) =>
                    entry.day === dayValue &&
                    String(entry.timeScheduleId) === timeId,
                )
                .map((entry) => entry.classRoomId),
            );
            const teacherError =
              teacherErrors[rowField(index, "teacherId")] ??
              (subject?.teacherInactive
                ? M.teacherInactive(subject.teacherName)
                : undefined);
            return (
              <li
                key={row.id}
                className="grid items-start gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto]"
              >
                <FormField
                  id={id("subjectId")}
                  label="Subject"
                  required
                  error={rowErrors?.subjectId?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.subjectId`)}
                      aria-label={`Subject, row ${index + 1}`}
                      disabled={!key}
                    >
                      <option value="">Select Subject</option>
                      {subjectChoices.map((choice) => (
                        <option key={choice.id} value={String(choice.id)}>
                          {choice.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
                <FormField
                  id={id("teacherId")}
                  label="Teacher"
                  error={teacherError}
                >
                  {(field) => (
                    <TextInput
                      {...field}
                      aria-label={`Teacher, row ${index + 1}`}
                      value={subject?.teacherName ?? ""}
                      placeholder="From Subject Assign"
                      disabled
                    />
                  )}
                </FormField>
                <FormField
                  id={id("timeScheduleId")}
                  label="Time"
                  required
                  error={rowErrors?.timeScheduleId?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.timeScheduleId`)}
                      aria-label={`Time, row ${index + 1}`}
                    >
                      <option value="">Select Time</option>
                      {slots.map((slot) => (
                        <option key={slot.id} value={String(slot.id)}>
                          {slot.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
                <FormField
                  id={id("classRoomId")}
                  label="Room"
                  error={rowErrors?.classRoomId?.message}
                  hint={M.autoRoomHint}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.classRoomId`)}
                      aria-label={`Room, row ${index + 1}`}
                    >
                      <option value="">Auto-assign</option>
                      {rooms.map((room) => {
                        const taken = inUse.has(room.id);
                        return (
                          <option
                            key={room.id}
                            value={String(room.id)}
                            disabled={taken}
                          >
                            {taken ? `${room.roomNo} (in use)` : room.roomNo}
                          </option>
                        );
                      })}
                    </Select>
                  )}
                </FormField>
                <IconButton
                  label={`Remove row ${index + 1}`}
                  icon={<Icon icon={Trash2} size={16} />}
                  className="size-10 xl:mt-7"
                  onClick={() => {
                    remove(index);
                    setTeacherErrors({});
                    // The trash is gone with its row: keep the focus nearby,
                    // on the + (after the render that may enable it).
                    setTimeout(() => addRowRef.current?.focus());
                  }}
                />
              </li>
            );
          })}
        </ul>
      </section>
    </FormPage>
  );
}
