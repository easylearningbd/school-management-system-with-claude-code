"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import {
  MARKS_REGISTER_NOUNS,
  MARKS_REGISTER_PATH,
  type MarksEditorRole,
} from "../../entities";
import type { MarksRegisterForEdit } from "../queries";
import { MARKS_REGISTER_MESSAGES as M } from "../rules";
import {
  updateMarksRegisterSchema,
  withGridChecks,
  type UpdateMarksRegisterInput,
  type UpdateMarksRegisterValues,
} from "../schemas";
import { MarksGridTable } from "./marks-grid";

// A-24 / T-09 Marks Register edit: the Add page's grid, filled in, with the
// class, section, exam type and subject locked. Students without an entry
// show empty inputs; students no longer in the class are marked "(Not in
// class)". Submit replaces the entries, unless someone saved since this page
// loaded: then nothing is saved and the page says to reload.

type MarksRegisterEditFormProps = {
  role: MarksEditorRole;
  register: MarksRegisterForEdit;
  save: (values: unknown) => Promise<ActionResult<{ id: number }>>;
};

type Values = UpdateMarksRegisterInput;

const m = recordMessages(MARKS_REGISTER_NOUNS);

export function MarksRegisterEditForm({
  role,
  register: saved,
  save,
}: MarksRegisterEditFormProps) {
  const router = useRouter();
  const list = MARKS_REGISTER_PATH[role];
  const { grid } = saved;
  const [leaving, setLeaving] = useState(false);
  // Another save came first: this copy is out of date.
  const [stale, setStale] = useState(false);
  const [resolver] = useState(() =>
    zodResolver(withGridChecks(updateMarksRegisterSchema, grid.parts)),
  );
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, UpdateMarksRegisterValues>({
    resolver,
    defaultValues: {
      updatedAt: saved.updatedAt,
      rows: grid.rows.map((row) => ({
        studentId: row.studentId,
        absent: row.absent,
        marks: grid.parts.map((part, index) => ({
          partId: part.id,
          mark: row.marks[index] ?? "",
        })),
      })),
    },
  });
  const { fields } = useFieldArray({ control, name: "rows" });
  const rows = useWatch({ control, name: "rows" });

  async function onValid(values: UpdateMarksRegisterValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(M.updated);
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
      if (result.code === "STALE") {
        setStale(true);
        toast.error(result.error);
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  /** Puts the server's messages under their inputs; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const names: Path<Values>[] = ["rows"];
    getValues("rows").forEach((row, i) =>
      row.marks.forEach((_, j) => names.push(`rows.${i}.marks.${j}.mark`)),
    );
    let shown = false;
    for (const name of names) {
      const message = fieldErrors[name];
      if (!message) continue;
      setError(name, { message }, { shouldFocus: !shown });
      shown = true;
    }
    return shown;
  }

  function onInvalid(): void {
    document
      .getElementById("marks-grid-error")
      ?.scrollIntoView({ block: "nearest" });
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid, onInvalid));
  const saving = isSubmitting || leaving;
  const fixed: [string, string, string][] = [
    ["class", "Class", grid.className],
    ["section", "Section", grid.sectionName],
    ["examType", "Exam Type", grid.examTypeName],
    ["subject", "Subject", grid.subjectName],
  ];

  return (
    <FormPage
      title="Marks Register"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Marks Register", href: list },
        { label: "Edit" },
      ]}
      cardTitle="Marks Register"
      cancelHref={list}
      submitLabel="Submit"
      savingLabel="Submitting…"
      submitIcon={<Icon icon={SquareCheckBig} size={16} />}
      saving={saving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        {fixed.map(([id, label, value]) => (
          <FormField key={id} id={id} label={label} required>
            {(field) => (
              <TextInput {...field} value={value} readOnly disabled />
            )}
          </FormField>
        ))}
      </div>
      {stale ? <Alert tone="danger" title={M.stale} /> : null}
      <MarksGridTable
        grid={grid}
        rowKeys={fields.map((field) => field.id)}
        markInput={(row, part) => register(`rows.${row}.marks.${part}.mark`)}
        absentInput={(row) =>
          register(`rows.${row}.absent`, {
            // Ticking clears the row; unticking gives empty inputs.
            onChange: () => {
              grid.parts.forEach((_, part) => {
                setValue(`rows.${row}.marks.${part}.mark`, "");
                clearErrors(`rows.${row}.marks.${part}.mark`);
              });
            },
          })
        }
        isAbsent={(row) => rows?.[row]?.absent === true}
        markError={(row, part) =>
          errors.rows?.[row]?.marks?.[part]?.mark?.message
        }
        error={errors.rows?.message ?? errors.rows?.root?.message}
        disabled={saving}
      />
    </FormPage>
  );
}
