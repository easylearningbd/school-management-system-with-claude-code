"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { FormPage, FormPageCard } from "@/components/shared/form-page";
import { ImageField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { recordMessages } from "@/lib/record";
import { GUARDIAN_NOUNS, STUDENTS_PATH } from "../../entities";
import {
  GUARDIAN_IMAGE_LABEL,
  GUARDIAN_TEXT_FIELDS,
  type GuardianImageField,
  type GuardianTextField,
} from "../rules";
import {
  currentImageIds,
  GUARDIAN_FORM_FIELDS,
  guardianSchema,
  toGuardianFormData,
  type GuardianInput,
  type GuardianRecord,
  type GuardianValues,
} from "../schemas";

// A-54 Parent Create / Parent Edit (Guardian Create.png). Two cards: Basic
// Information (father, mother, status) and Contact Information (the
// guardian). The design's "Import From Staff" and Account Information are
// left out: a guardian has no login (OQ-7). "+ Import" is not built yet.

type GuardianFormProps = {
  /** The guardian being edited, or null on the Create page. */
  guardian: GuardianRecord | null;
  /** createGuardian, or updateGuardian bound to the guardian's id. */
  save: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

const LIST = STUDENTS_PATH.guardians;
const GRID = "grid gap-x-6 gap-y-5 md:grid-cols-2 lg:grid-cols-4";

const EMPTY: GuardianInput = {
  fatherName: "",
  fatherPhone: "",
  fatherProfession: "",
  fatherImage: undefined,
  motherName: "",
  motherPhone: "",
  motherProfession: "",
  motherImage: undefined,
  fatherNationality: "",
  fatherIdNumber: "",
  motherIdNumber: "",
  status: "ACTIVE",
  name: "",
  phone: "",
  profession: "",
  image: undefined,
  email: "",
  address: "",
  relation: "",
  position: "",
  placeOfWork: "",
};

function defaultsOf(guardian: GuardianRecord | null): GuardianInput {
  if (!guardian) return EMPTY;
  const values: GuardianInput = { ...EMPTY, status: guardian.status };
  for (const field of Object.keys(
    GUARDIAN_TEXT_FIELDS,
  ) as GuardianTextField[]) {
    values[field] = guardian[field] ?? "";
  }
  return values;
}

type TextOptions = Pick<
  ComponentProps<"input">,
  "type" | "inputMode" | "autoComplete"
> & { required?: boolean };

export function GuardianForm({ guardian, save }: GuardianFormProps) {
  const m = recordMessages(GUARDIAN_NOUNS);
  const router = useRouter();
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<GuardianInput, unknown, GuardianValues>({
    resolver: zodResolver(guardianSchema),
    defaultValues: defaultsOf(guardian),
  });
  const savedImages = guardian ? currentImageIds(guardian) : null;

  async function onValid(values: GuardianValues): Promise<void> {
    try {
      const result = await save(toGuardianFormData(values));
      if (result.ok) {
        toast.success(guardian ? m.updated : m.created);
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (showFieldErrors(result.fieldErrors, GUARDIAN_FORM_FIELDS, setError)) {
        return;
      }
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(LIST);
      }
    } catch {
      // The request itself failed (offline, server down, too large).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));

  function text(
    name: GuardianTextField,
    placeholder: string,
    { required = false, type = "text", ...input }: TextOptions = {},
  ) {
    return (
      <FormField
        id={name}
        label={GUARDIAN_TEXT_FIELDS[name].label}
        required={required}
        error={errors[name]?.message}
      >
        {(field) => (
          <TextInput
            {...field}
            {...register(name)}
            type={type}
            autoComplete="off"
            placeholder={placeholder}
            {...input}
          />
        )}
      </FormField>
    );
  }

  function phone(
    name: "phone" | "fatherPhone" | "motherPhone",
    placeholder: string,
    required = false,
  ) {
    return text(name, placeholder, { required, type: "tel", inputMode: "tel" });
  }

  function image(name: GuardianImageField) {
    const savedId = savedImages?.[name] ?? null;
    return (
      <FormField
        id={name}
        label={GUARDIAN_IMAGE_LABEL[name]}
        error={errors[name]?.message}
      >
        {(field) => (
          <Controller
            control={control}
            name={name}
            render={({ field: { value, onChange, onBlur } }) => (
              <ImageField
                {...field}
                name={name}
                label={GUARDIAN_IMAGE_LABEL[name]}
                value={value}
                onChange={(file) => {
                  onChange(file);
                  // Quick feedback; the server checks the file again.
                  void trigger(name);
                }}
                onBlur={onBlur}
                currentSrc={savedId === null ? null : fileUrl(savedId)}
              />
            )}
          />
        )}
      </FormField>
    );
  }

  return (
    <FormPage
      title={guardian ? "Parent Edit" : "Parent Create"}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        guardian
          ? { label: "Parent List", href: LIST }
          : { label: "Parent Create", href: LIST },
        { label: guardian ? "Edit" : "Add New" },
      ]}
      actions={
        <Button size="lg" unavailable icon={<Icon icon={Plus} size={16} />}>
          Import
        </Button>
      }
      cancelHref={LIST}
      submitLabel={guardian ? "Update" : "Submit"}
      savingLabel={guardian ? "Updating…" : "Submitting…"}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      <FormPageCard title="Basic Information">
        <div className={GRID}>
          {text("fatherName", "Enter Father Name")}
          {phone("fatherPhone", "Enter Father Mobile")}
          {text("fatherProfession", "Enter Father Profession")}
          {image("fatherImage")}
          {text("motherName", "Enter Mother Name")}
          {phone("motherPhone", "Enter Mother Mobile")}
          {text("motherProfession", "Enter Mother Profession")}
          {image("motherImage")}
          {text("fatherNationality", "Father Nationality")}
          {text("fatherIdNumber", "Father ID")}
          {text("motherIdNumber", "Mother ID")}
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
      </FormPageCard>
      <FormPageCard title="Contact Information">
        <div className={GRID}>
          {text("name", "Enter Guardian Name", { required: true })}
          {phone("phone", "Enter Guardian Mobile", true)}
          {text("profession", "Enter Guardian Profession")}
          {image("image")}
          {text("email", "Enter Guardian Email", {
            type: "email",
            inputMode: "email",
          })}
          {text("address", "Enter Guardian Address")}
          {text("relation", "Enter Guardian Relation")}
          {text("position", "Job Title Or Designation")}
          <div className="md:col-span-2 lg:col-span-4">
            {text("placeOfWork", "Company/Organization Name")}
          </div>
        </div>
      </FormPageCard>
    </FormPage>
  );
}
