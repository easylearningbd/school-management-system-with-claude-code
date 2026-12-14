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
import { ACADEMIC_PATH, SUBJECT_NOUNS } from "../../entities";
import {
  CATEGORY_LABEL,
  SUBJECT_CATEGORIES,
  SUBJECT_TYPES,
  TYPE_LABEL,
} from "../rules";
import {
  subjectSchema,
  type SubjectInput,
  type SubjectRecord,
  type SubjectValues,
} from "../schemas";

// A-08 Create Subject (Subject Add.png): Name (wide) | Code | Category, then
// Type | Status. The edit page (no design) is the same form, filled in,
// titled "Edit Subject", with Update.

type SubjectFormProps = {
  /** The subject being edited, or null on the Create page. */
  subject: SubjectRecord | null;
  /** createSubject, or updateSubject bound to the subject's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

const FIELDS = ["name", "code", "category", "type", "status"] as const;
const LIST = ACADEMIC_PATH.subjects;

export function SubjectForm({ subject, save }: SubjectFormProps) {
  const m = recordMessages(SUBJECT_NOUNS);
  const router = useRouter();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SubjectInput, unknown, SubjectValues>({
    resolver: zodResolver(subjectSchema),
    defaultValues: subject
      ? {
          name: subject.name,
          code: subject.code,
          category: subject.category,
          type: subject.type,
          status: subject.status,
        }
      : {
          name: "",
          code: "",
          category: "MANDATORY",
          type: "THEORY",
          status: "ACTIVE",
        },
  });

  async function onValid(values: SubjectValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(subject ? m.updated : m.created);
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
  const title = subject ? m.editTitle : "Create Subject";

  return (
    <FormPage
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: SUBJECT_NOUNS.title, href: LIST },
        { label: subject ? "Edit" : "Add New" },
      ]}
      cardTitle={title}
      cancelHref={LIST}
      submitLabel={subject ? "Update" : "Submit"}
      savingLabel={subject ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-4">
        <div className="md:col-span-2">
          <FormField
            id="name"
            label="Name"
            required
            error={errors.name?.message}
          >
            {(field) => (
              <TextInput
                {...field}
                {...register("name")}
                autoComplete="off"
                placeholder="Enter Name"
              />
            )}
          </FormField>
        </div>
        <FormField id="code" label="Code" required error={errors.code?.message}>
          {(field) => (
            <TextInput
              {...field}
              {...register("code")}
              autoComplete="off"
              spellCheck={false}
              placeholder="Enter Code"
            />
          )}
        </FormField>
        <FormField
          id="category"
          label="Category"
          required
          error={errors.category?.message}
        >
          {(field) => (
            <Select {...field} {...register("category")}>
              {SUBJECT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABEL[category]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <div className="md:col-span-2">
          <FormField
            id="type"
            label="Type"
            required
            error={errors.type?.message}
          >
            {(field) => (
              <Select {...field} {...register("type")}>
                {SUBJECT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABEL[type]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <div className="md:col-span-2">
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
      </div>
    </FormPage>
  );
}
