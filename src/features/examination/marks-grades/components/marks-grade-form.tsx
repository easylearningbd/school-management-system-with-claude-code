"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { EXAMINATION_PATH, MARKS_GRADE_NOUNS } from "../../entities";
import {
  marksGradeSchema,
  type MarksGradeInput,
  type MarksGradeRow,
  type MarksGradeValues,
} from "../schemas";

// A-20 Marks Grade add (Marks Grade Add 2.png): one card titled "Marks
// Grade", two columns: Name | Point, Percent From | Percent Upto, Remarks |
// Status; Cancel / Submit. The edit page (no design) is the same form,
// filled in, with "Edit" in the breadcrumb and Update.

type MarksGradeFormProps = {
  /** The grade being edited, or null on the add page. */
  grade: MarksGradeRow | null;
  /** createMarksGrade, or updateMarksGrade bound to the grade's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

const FIELDS = [
  "name",
  "point",
  "percentFrom",
  "percentUpto",
  "remarks",
  "status",
] as const;
const LIST = EXAMINATION_PATH.marksGrades;
const TITLE = MARKS_GRADE_NOUNS.title;

export function MarksGradeForm({ grade, save }: MarksGradeFormProps) {
  const m = recordMessages(MARKS_GRADE_NOUNS);
  const router = useRouter();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MarksGradeInput, unknown, MarksGradeValues>({
    resolver: zodResolver(marksGradeSchema),
    defaultValues: grade
      ? {
          name: grade.name,
          point: grade.point,
          percentFrom: String(grade.percentFrom),
          percentUpto: String(grade.percentUpto),
          remarks: grade.remarks ?? "",
          status: grade.status,
        }
      : {
          name: "",
          point: "",
          percentFrom: "",
          percentUpto: "",
          remarks: "",
          status: "ACTIVE",
        },
  });

  async function onValid(values: MarksGradeValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(grade ? m.updated : m.created);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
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

  return (
    <FormPage
      title={TITLE}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: TITLE, href: LIST },
        { label: grade ? "Edit" : "Add New" },
      ]}
      cardTitle={TITLE}
      cancelHref={LIST}
      submitLabel={grade ? "Update" : "Submit"}
      savingLabel={grade ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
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
          id="point"
          label="Point"
          required
          error={errors.point?.message}
        >
          {(field) => (
            <TextInput
              {...field}
              {...register("point")}
              autoComplete="off"
              inputMode="decimal"
              placeholder="Enter Point"
            />
          )}
        </FormField>
        <FormField
          id="percentFrom"
          label="Percent From"
          required
          error={errors.percentFrom?.message}
        >
          {(field) => (
            <TextInput
              {...field}
              {...register("percentFrom")}
              autoComplete="off"
              inputMode="numeric"
              placeholder="Enter Percent From"
            />
          )}
        </FormField>
        <FormField
          id="percentUpto"
          label="Percent Upto"
          required
          error={errors.percentUpto?.message}
        >
          {(field) => (
            <TextInput
              {...field}
              {...register("percentUpto")}
              autoComplete="off"
              inputMode="numeric"
              placeholder="Enter Percent Upto"
            />
          )}
        </FormField>
        <FormField id="remarks" label="Remarks" error={errors.remarks?.message}>
          {(field) => (
            <TextInput
              {...field}
              {...register("remarks")}
              autoComplete="off"
              placeholder="Enter Remarks"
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
      </div>
    </FormPage>
  );
}
