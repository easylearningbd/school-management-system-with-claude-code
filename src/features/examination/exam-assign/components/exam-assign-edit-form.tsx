"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { useSingleSubmit } from "@/components/shared/record-form";
import { TextInput } from "@/components/ui/text-input";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { EXAM_ASSIGN_NOUNS, EXAMINATION_PATH } from "../../entities";
import type { ExamAssignForEdit } from "../queries";
import { EXAM_ASSIGN_MESSAGES as M, markLabel, totalOf } from "../rules";
import {
  examAssignPartsSchema,
  type ExamAssignPartsInput,
  type ExamAssignPartsValues,
} from "../schemas";
import { MarksCard } from "./marks-card";

// A-22 Exam Assign edit (no design of its own: the Add page, filled in).
// One assign: its exam type, class, section and subject are fixed (shown
// read-only); its mark rows change, and Update replaces them and the total
// in one go. Then back to the list.

type ExamAssignEditFormProps = {
  assign: ExamAssignForEdit;
  save: (values: unknown) => Promise<ActionResult<{ id: number }>>;
};

const LIST = EXAMINATION_PATH.examAssign;
const m = recordMessages(EXAM_ASSIGN_NOUNS);

export function ExamAssignEditForm({ assign, save }: ExamAssignEditFormProps) {
  const router = useRouter();
  const addRef = useRef<HTMLButtonElement>(null);
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const [resolver] = useState(() =>
    zodResolver(examAssignPartsSchema(assign.subjectName)),
  );
  const {
    register,
    control,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ExamAssignPartsInput, unknown, ExamAssignPartsValues>({
    resolver,
    defaultValues: { parts: assign.parts },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "parts" });
  const parts = useWatch({ control, name: "parts" });
  const total = markLabel(
    totalOf((parts ?? []).map((part) => String(part.mark ?? ""))),
  );

  async function onValid(values: ExamAssignPartsValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(M.updated);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (result.code === "NOT_FOUND") {
        toast.error(result.error);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  /** Puts the server's messages under their fields; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const names: Path<ExamAssignPartsInput>[] = ["parts"];
    getValues("parts").forEach((_, j) =>
      names.push(`parts.${j}.title`, `parts.${j}.mark`),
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

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const fixed: [string, string, string][] = [
    ["examType", "Exam Type", assign.examTypeName],
    ["class", "Class", assign.className],
    ["section", "Section", assign.sectionName],
    ["subject", "Subjects", assign.subjectName],
  ];

  return (
    <FormPage
      title="Exam Assign"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: "Exam Assign", href: LIST },
        { label: "Edit" },
      ]}
      cardTitle="Exam Assign"
      cancelHref={LIST}
      submitLabel="Update"
      savingLabel="Updating…"
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        {fixed.map(([id, label, value]) => (
          <FormField key={id} id={id} label={label} required>
            {(field) => (
              <TextInput {...field} value={value} readOnly disabled />
            )}
          </FormField>
        ))}
      </div>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <MarksCard
          idPrefix="edit"
          subjectName={assign.subjectName}
          rows={fields}
          titleInput={(row) => register(`parts.${row}.title`)}
          markInput={(row) => register(`parts.${row}.mark`)}
          rowErrors={(row) => ({
            title: errors.parts?.[row]?.title?.message,
            mark: errors.parts?.[row]?.mark?.message,
          })}
          error={errors.parts?.message ?? errors.parts?.root?.message}
          total={total}
          onAdd={() => append({ title: "", mark: "" })}
          onRemove={remove}
          addRef={addRef}
        />
      </div>
    </FormPage>
  );
}
