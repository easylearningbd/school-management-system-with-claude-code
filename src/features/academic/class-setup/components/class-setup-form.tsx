"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import { ACADEMIC_PATH, CLASS_SETUP_NOUNS } from "../../entities";
import {
  CLASS_SETUP_MESSAGES,
  classSetupSchema,
  type ClassSetupInput,
  type ClassSetupOptions,
  type ClassSetupRecord,
  type ClassSetupValues,
} from "../schemas";

// A-06 Class Setup add (Class Setup Add 2.png): Class | Status, then one
// checkbox per section. The edit page (no design) is the same form, filled
// in, titled "Edit Class Setup", with Update.

type ClassSetupFormProps = {
  options: ClassSetupOptions;
  /** The setup being edited, or null on the Add page. */
  setup: ClassSetupRecord | null;
  /** createClassSetup, or updateClassSetup bound to the setup's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

const M = CLASS_SETUP_MESSAGES;
const FIELDS = ["classId", "sectionIds", "status"] as const;
const LIST = ACADEMIC_PATH.classSetup;

export function ClassSetupForm({ options, setup, save }: ClassSetupFormProps) {
  const m = recordMessages(CLASS_SETUP_NOUNS);
  const router = useRouter();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClassSetupInput, unknown, ClassSetupValues>({
    resolver: zodResolver(classSetupSchema),
    defaultValues: setup
      ? {
          classId: String(setup.classId),
          sectionIds: setup.sectionIds,
          status: setup.status,
        }
      : { classId: "", sectionIds: [], status: "ACTIVE" },
  });

  async function onValid(values: ClassSetupValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(setup ? m.updated : m.created);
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
  const title = setup ? m.editTitle : CLASS_SETUP_NOUNS.title;

  return (
    <FormPage
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: CLASS_SETUP_NOUNS.title, href: LIST },
        { label: setup ? "Edit" : "Add New" },
      ]}
      cardTitle={title}
      cancelHref={LIST}
      submitLabel={setup ? "Update" : "Submit"}
      savingLabel={setup ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <FormField
          id="classId"
          label="Class"
          required
          error={errors.classId?.message}
          hint={options.classes.length === 0 ? M.noClasses : undefined}
        >
          {(field) => (
            <Select {...field} {...register("classId")}>
              <option value="">Select Class</option>
              {options.classes.map((choice) => (
                <option key={choice.id} value={String(choice.id)}>
                  {choice.label}
                </option>
              ))}
            </Select>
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
        <div className="md:col-span-2">
          <Controller
            control={control}
            name="sectionIds"
            render={({ field }) => (
              <FormFieldset
                id="sectionIds"
                legend="Section"
                required
                error={errors.sectionIds?.message}
                hint={options.sections.length === 0 ? M.noSections : undefined}
              >
                {options.sections.map((choice, index) => (
                  <Checkbox
                    key={choice.id}
                    // Errors move focus to the first checkbox.
                    ref={index === 0 ? field.ref : undefined}
                    name={field.name}
                    value={choice.id}
                    label={choice.label}
                    checked={field.value.includes(choice.id)}
                    onBlur={field.onBlur}
                    onChange={(event) =>
                      field.onChange(
                        event.target.checked
                          ? [...field.value, choice.id]
                          : field.value.filter((id) => id !== choice.id),
                      )
                    }
                  />
                ))}
              </FormFieldset>
            )}
          />
        </div>
      </div>
    </FormPage>
  );
}
