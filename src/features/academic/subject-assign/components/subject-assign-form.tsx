"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { ACADEMIC_PATH, SUBJECT_ASSIGN_NOUNS } from "../../entities";
import { rowField, SUBJECT_ASSIGN_MESSAGES } from "../rules";
import {
  subjectAssignSchema,
  type SubjectAssignInput,
  type SubjectAssignOptions,
  type SubjectAssignRecord,
  type SubjectAssignValues,
} from "../schemas";

// A-10 Subject Assign add (Subject Assign Add.png): Class | Section | Status,
// then "Add Subject And Teacher" with one row per subject (Subject, Teacher,
// trash) and a + that adds a row. It starts with one empty row, as designed.
// The edit page (no design) is the same form, filled in, titled "Edit
// Subject Assign", with Update.

type SubjectAssignFormProps = {
  /** Each class with the sections it offers (Class Setup). */
  classes: ClassSectionChoice[];
  options: SubjectAssignOptions;
  /** The assign being edited, or null on the Add page. */
  assign: SubjectAssignRecord | null;
  /** createSubjectAssign, or updateSubjectAssign bound to the assign's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

const M = SUBJECT_ASSIGN_MESSAGES;
const LIST = ACADEMIC_PATH.subjectAssign;
const BLANK_ROW = { subjectId: "", teacherId: "" };

type Field = Path<SubjectAssignInput>;

/** Every field a message can go under, in the order focus looks for one. */
function fieldsOf(rowCount: number): Field[] {
  const rows = Array.from({ length: rowCount }, (_, index) => [
    rowField(index, "subjectId"),
    rowField(index, "teacherId"),
  ]).flat();
  return ["classId", "sectionId", "status", "rows", ...rows];
}

export function SubjectAssignForm({
  classes,
  options,
  assign,
  save,
}: SubjectAssignFormProps) {
  const m = recordMessages(SUBJECT_ASSIGN_NOUNS);
  const router = useRouter();
  const rowsHeadingId = useId();
  const addRowRef = useRef<HTMLButtonElement>(null);
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SubjectAssignInput, unknown, SubjectAssignValues>({
    resolver: zodResolver(subjectAssignSchema),
    defaultValues: assign
      ? {
          classId: String(assign.classId),
          sectionId: String(assign.sectionId),
          status: assign.status,
          rows: assign.rows.map((row) => ({
            subjectId: String(row.subjectId),
            teacherId: row.teacherId,
          })),
        }
      : { classId: "", sectionId: "", status: "ACTIVE", rows: [BLANK_ROW] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "rows" });
  const rows = useWatch({ control, name: "rows" });
  const chosenSubjects = rows.map((row) => String(row.subjectId));
  const allSubjectsUsed = fields.length >= options.subjects.length;

  async function onValid(values: SubjectAssignValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(assign ? m.updated : m.created);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (
        showFieldErrors(result.fieldErrors, fieldsOf(fields.length), setError)
      )
        return;
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(LIST);
      }
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const title = assign ? m.editTitle : SUBJECT_ASSIGN_NOUNS.title;
  // An empty list, or too many rows: one message for the rows as a whole.
  const rowsError = errors.rows?.message ?? errors.rows?.root?.message;

  return (
    <FormPage
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: SUBJECT_ASSIGN_NOUNS.title, href: LIST },
        { label: assign ? "Edit" : "Add New" },
      ]}
      cardTitle={title}
      cancelHref={LIST}
      submitLabel={assign ? "Update" : "Submit"}
      savingLabel={assign ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
          classHint={classes.length === 0 ? M.noClasses : undefined}
        />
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
      </div>

      <section aria-labelledby={rowsHeadingId} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h3
            id={rowsHeadingId}
            className="text-base font-semibold text-heading"
          >
            Add Subject And Teacher
          </h3>
          <Button
            ref={addRowRef}
            type="button"
            size="lg"
            aria-label="Add a subject and teacher"
            title="Add a subject and teacher"
            disabled={allSubjectsUsed}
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
        {options.subjects.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noSubjects}</p>
        ) : null}
        {options.teachers.length === 0 ? (
          <p className="text-xs text-muted-foreground">{M.noTeachers}</p>
        ) : null}

        <ul className="flex flex-col gap-4 md:pl-2">
          {fields.map((row, index) => {
            const subjectId = `rows-${index}-subjectId`;
            const teacherId = `rows-${index}-teacherId`;
            const rowErrors = errors.rows?.[index];
            return (
              <li
                key={row.id}
                className="grid items-start gap-x-4 gap-y-3 md:grid-cols-[1fr_1fr_auto]"
              >
                <FormField
                  id={subjectId}
                  label="Subject"
                  required
                  error={rowErrors?.subjectId?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.subjectId`)}
                      aria-label={`Subject, row ${index + 1}`}
                    >
                      <option value="">Select Subject</option>
                      {options.subjects.map((choice) => {
                        const value = String(choice.id);
                        const elsewhere = chosenSubjects.some(
                          (chosen, other) =>
                            other !== index && chosen === value,
                        );
                        return (
                          <option
                            key={choice.id}
                            value={value}
                            disabled={elsewhere}
                          >
                            {choice.label}
                          </option>
                        );
                      })}
                    </Select>
                  )}
                </FormField>
                <FormField
                  id={teacherId}
                  label="Teacher"
                  required
                  error={rowErrors?.teacherId?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      {...register(`rows.${index}.teacherId`)}
                      aria-label={`Teacher, row ${index + 1}`}
                    >
                      <option value="">Select Teacher</option>
                      {options.teachers.map((choice) => (
                        <option key={choice.id} value={choice.id}>
                          {choice.label}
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
