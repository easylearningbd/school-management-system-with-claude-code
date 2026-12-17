"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Button, IconButton } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { EXAM_ROUTINE_PATH, type RoutineEditorRole } from "../../entities";
import type { ExamRoutineForEdit, ExamRoutineFormOptions } from "../queries";
import { EXAM_ROUTINE_MESSAGES as M, examSubjectsKey } from "../rules";
import {
  examRoutineSchema,
  type ExamRoutineInput,
  type ExamRoutineValues,
} from "../schemas";

// A-17 / T-07 Exam Routine add (Exam Routine Add.png) and edit: Class,
// Section (only the class's linked sections; disabled until a class is
// chosen), Type and Date, then "Add Subject Time Room" with a + that adds a
// row: Subject (the class-section's Subject Assign subjects), Time (an Exam
// slot) and Room, and a trash. One row per Exam slot at most. Saved all or
// nothing; each row's problem shows under that row. Then back to the list.

type ExamRoutineFormProps = {
  role: RoutineEditorRole;
  options: ExamRoutineFormOptions;
  /** The routine being edited; null on the Add page. */
  routine: ExamRoutineForEdit | null;
  save: (values: unknown) => Promise<ActionResult<{ id: number }>>;
};

const BLANK_ROW = { subjectId: "", timeScheduleId: "", classRoomId: "" };
const ROW_INPUTS = ["subjectId", "timeScheduleId", "classRoomId"] as const;
type Field = Path<ExamRoutineInput>;

function defaultsOf(routine: ExamRoutineForEdit | null): ExamRoutineInput {
  if (!routine) {
    return {
      classId: "",
      sectionId: "",
      examTypeId: "",
      examDate: "",
      rows: [],
    };
  }
  return {
    classId: String(routine.classId),
    sectionId: String(routine.sectionId),
    examTypeId: String(routine.examTypeId),
    examDate: routine.examDate,
    rows: routine.rows.map((row) => ({
      subjectId: String(row.subjectId),
      timeScheduleId: String(row.timeScheduleId),
      classRoomId: String(row.classRoomId),
    })),
  };
}

export function ExamRoutineForm({
  role,
  options,
  routine,
  save,
}: ExamRoutineFormProps) {
  const router = useRouter();
  const rowsHeadingId = useId();
  const addRowRef = useRef<HTMLButtonElement>(null);
  const list = EXAM_ROUTINE_PATH[role];
  const editing = routine !== null;
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ExamRoutineInput, unknown, ExamRoutineValues>({
    resolver: zodResolver(examRoutineSchema),
    defaultValues: defaultsOf(routine),
  });
  const { fields, append, remove } = useFieldArray({ control, name: "rows" });
  const [classValue, sectionValue] = useWatch({
    control,
    name: ["classId", "sectionId"],
  });
  const key =
    classValue && sectionValue
      ? examSubjectsKey(Number(classValue), Number(sectionValue))
      : null;
  const subjects = key ? (options.subjects[key] ?? []) : [];
  const allSlotsUsed = fields.length >= options.slots.length;

  // Another class-section has other subjects: chosen ones no longer apply.
  const shownKey = useRef(key);
  useEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    getValues("rows").forEach((_, index) =>
      setValue(`rows.${index}.subjectId`, ""),
    );
  }, [key, getValues, setValue]);

  async function onValid(values: ExamRoutineValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(editing ? M.updated : M.created);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (result.code === "NOT_FOUND") {
        toast.error(result.error);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.saveFailed);
    }
  }

  /** Puts the server's messages under their fields; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const names: Field[] = [
      "classId",
      "sectionId",
      "examTypeId",
      "examDate",
      "rows",
    ];
    getValues("rows").forEach((_, index) =>
      ROW_INPUTS.forEach((name) => names.push(`rows.${index}.${name}`)),
    );
    let focused = false;
    for (const name of names) {
      const message = fieldErrors[name];
      if (!message) continue;
      setError(name, { message }, { shouldFocus: !focused });
      focused = true;
    }
    return focused;
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const rowsError = errors.rows?.message ?? errors.rows?.root?.message;

  return (
    <FormPage
      title="Exam Routine"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Exam Routine", href: list },
        { label: editing ? "Edit" : "Add New" },
      ]}
      cardTitle="Exam Routine"
      cancelHref={list}
      submitLabel={editing ? "Update" : "Submit"}
      savingLabel={editing ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={options.classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
        />
        <FormField
          id="examTypeId"
          label="Type"
          required
          error={errors.examTypeId?.message}
        >
          {(field) => (
            <Select {...field} {...register("examTypeId")}>
              <option value="">Select Type</option>
              {options.examTypes.map((type) => (
                <option key={type.id} value={String(type.id)}>
                  {type.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="examDate"
          label="Date"
          required
          error={errors.examDate?.message}
        >
          {(field) => <DateInput {...field} {...register("examDate")} />}
        </FormField>
      </div>

      <section aria-labelledby={rowsHeadingId} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h3
            id={rowsHeadingId}
            className="text-base font-semibold text-heading"
          >
            Add Subject Time Room
          </h3>
          <Button
            ref={addRowRef}
            type="button"
            size="lg"
            aria-label="Add a subject"
            title="Add a subject"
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
        {options.slots.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noSlots}</p>
        ) : null}
        {key && subjects.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noSubjectsHint}</p>
        ) : null}

        <ul className="flex flex-col gap-4 md:pl-2">
          {fields.map((row, index) => {
            const id = (name: string) => `rows-${index}-${name}`;
            const rowErrors = errors.rows?.[index];
            return (
              <li
                key={row.id}
                className="grid items-start gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-[1fr_1fr_1fr_auto]"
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
                      {subjects.map((choice) => (
                        <option key={choice.id} value={String(choice.id)}>
                          {choice.label}
                        </option>
                      ))}
                    </Select>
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
                      {options.slots.map((slot) => (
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
                  required
                  error={rowErrors?.classRoomId?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.classRoomId`)}
                      aria-label={`Room, row ${index + 1}`}
                    >
                      <option value="">Select Room</option>
                      {options.rooms.map((room) => (
                        <option key={room.id} value={String(room.id)}>
                          {room.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
                <IconButton
                  label={`Remove row ${index + 1}`}
                  icon={<Icon icon={Trash2} size={16} />}
                  className="size-10 md:mt-7"
                  onClick={() => {
                    remove(index);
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
