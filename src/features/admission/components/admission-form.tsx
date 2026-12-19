"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type BaseSyntheticEvent, useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FileField, ImageField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import {
  GENDER_LABEL,
  GENDERS,
  RELIGIONS,
} from "@/features/students/students/rules";
import type { ActionResult } from "@/lib/action-result";
import { ADMISSION_DOCUMENT_ACCEPT } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import {
  ADMISSION_IMAGE_LABEL,
  ADMISSION_MESSAGES as M,
  ADMISSION_TEXT_FIELDS,
  type AdmissionImageField,
  type AdmissionTextField,
  HONEYPOT_FIELD,
} from "../rules";
import {
  ADMISSION_FORM_FIELDS,
  admissionSchema,
  toAdmissionFormData,
  type AdmissionChoices,
  type AdmissionInput,
  type AdmissionValues,
} from "../schemas";

// P-03 Online Admission (onlineadmission.png): one page, two columns (one
// on phones), then a full-width SUBMIT. File inputs are our design system's
// ImageField / FileField, not the screenshot's "Browse" box. After a send
// the form and its files clear and the page scrolls to the message.

type AdmissionFormProps = {
  choices: AdmissionChoices;
  /** submitOnlineAdmission. */
  submit: (
    formData: FormData,
  ) => Promise<ActionResult<{ applicationNo: string }>>;
};

const EMPTY: AdmissionInput = {
  firstName: "",
  lastName: "",
  email: "",
  dateOfBirth: "",
  studentImage: undefined,
  sessionId: "",
  classId: "",
  sectionId: "",
  shiftId: "",
  gender: "",
  religion: "",
  attendedPreviously: false,
  previousSchoolName: "",
  placeOfBirth: "",
  nationality: "",
  spokenLanguage: "",
  residenceAddress: "",
  documentName: "",
  document: undefined,
  guardianName: "",
  guardianPhone: "",
  guardianImage: undefined,
  guardianProfession: "",
  fatherName: "",
  fatherPhone: "",
  fatherNationality: "",
  fatherImage: undefined,
  fatherProfession: "",
  motherName: "",
  motherPhone: "",
  motherImage: undefined,
  motherProfession: "",
};

/** What the box above the form says after a send. */
type Outcome =
  | { kind: "sent"; applicationNo: string | null }
  | { kind: "failed"; message: string };

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AdmissionForm({ choices, submit }: AdmissionFormProps) {
  const today = todayAtSchool();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<AdmissionInput, unknown, AdmissionValues>({
    resolver: zodResolver(admissionSchema),
    defaultValues: EMPTY,
  });
  const attendedPreviously = useWatch({ control, name: "attendedPreviously" });

  // A new outcome comes into view and is read out.
  useEffect(() => {
    const box = messageRef.current;
    if (!outcome || !box) return;
    box.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
    box.focus({ preventScroll: true });
  }, [outcome]);

  async function onValid(
    values: AdmissionValues,
    event?: BaseSyntheticEvent,
  ): Promise<void> {
    setOutcome(null);
    // The spam check's hidden field, as the form holds it (not a form value).
    const form: unknown = event?.target;
    const trap =
      form instanceof HTMLFormElement
        ? form.elements.namedItem(HONEYPOT_FIELD)
        : null;
    try {
      const data = toAdmissionFormData(values);
      data.append(
        HONEYPOT_FIELD,
        trap instanceof HTMLInputElement ? trap.value : "",
      );
      const result = await submit(data);
      if (result.ok) {
        reset(EMPTY);
        if (trap instanceof HTMLInputElement) trap.value = "";
        setOutcome({
          kind: "sent",
          applicationNo: result.data?.applicationNo ?? null,
        });
        return;
      }
      if (
        showFieldErrors(result.fieldErrors, ADMISSION_FORM_FIELDS, setError)
      ) {
        return;
      }
      setOutcome({ kind: "failed", message: result.error });
    } catch {
      // The request itself failed (offline, server down, too large).
      setOutcome({ kind: "failed", message: M.sendFailed });
    }
  }

  const onSubmit = useSingleSubmit(
    handleSubmit(onValid, () => setOutcome(null)),
  );

  function text(
    name: AdmissionTextField,
    placeholder: string,
    {
      required = false,
      type = "text",
    }: { required?: boolean; type?: string } = {},
  ) {
    return (
      <FormField
        id={name}
        label={ADMISSION_TEXT_FIELDS[name].label}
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
          />
        )}
      </FormField>
    );
  }

  function select(
    name: "sessionId" | "shiftId" | "gender" | "religion",
    label: string,
    options: readonly { value: string; label: string }[],
    required = false,
  ) {
    return (
      <FormField
        id={name}
        label={label}
        required={required}
        error={errors[name]?.message}
      >
        {(field) => (
          <Select {...field} {...register(name)}>
            <option value="">Select</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
    );
  }

  function image(name: AdmissionImageField) {
    const label = ADMISSION_IMAGE_LABEL[name];
    return (
      <FormField id={name} label={label} error={errors[name]?.message}>
        {(field) => (
          <Controller
            control={control}
            name={name}
            render={({ field: { value, onChange, onBlur } }) => (
              <ImageField
                {...field}
                name={name}
                label={label}
                value={value}
                onChange={(file) => {
                  onChange(file);
                  // Quick feedback; the server checks the file again.
                  void trigger(name);
                }}
                onBlur={onBlur}
                onRemove={() => {
                  onChange(undefined);
                  void trigger(name);
                }}
              />
            )}
          />
        )}
      </FormField>
    );
  }

  const fromChoices = (list: readonly { id: number; label: string }[]) =>
    list.map((choice) => ({ value: String(choice.id), label: choice.label }));
  const listed = (values: readonly string[]) =>
    values.map((value) => ({ value, label: value }));

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="relative flex flex-col gap-6"
    >
      <div
        ref={messageRef}
        tabIndex={-1}
        className="scroll-mt-28 outline-none empty:hidden"
      >
        {outcome?.kind === "sent" ? (
          <Alert tone="success" title={M.thanks}>
            {outcome.applicationNo ? M.numberIs(outcome.applicationNo) : null}
          </Alert>
        ) : outcome?.kind === "failed" ? (
          <Alert tone="danger" title={outcome.message} />
        ) : null}
      </div>

      {/* Spam check: people never see or fill this (HONEYPOT_FIELD). */}
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] top-0 h-px w-px overflow-hidden"
      >
        <label htmlFor={HONEYPOT_FIELD}>Leave this field empty</label>
        <input
          id={HONEYPOT_FIELD}
          name={HONEYPOT_FIELD}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        {text("firstName", "Enter First Name", { required: true })}
        {text("lastName", "Enter Last Name", { required: true })}
        {text("email", "Type Email Address", { required: true, type: "email" })}
        <FormField
          id="dateOfBirth"
          label="Date Of Birth"
          required
          error={errors.dateOfBirth?.message}
        >
          {(field) => (
            <DateInput {...field} {...register("dateOfBirth")} max={today} />
          )}
        </FormField>
        {image("studentImage")}
        {select(
          "sessionId",
          "Academic Year Session",
          fromChoices(choices.sessions),
          true,
        )}
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={choices.classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
        />
        {select("shiftId", "Shift", fromChoices(choices.shifts))}
        {select(
          "gender",
          "Gender",
          GENDERS.map((value) => ({ value, label: GENDER_LABEL[value] })),
          true,
        )}
        {select("religion", "Religion", listed(RELIGIONS), true)}
        <div className="flex flex-col gap-5">
          <FormFieldset
            id="attendedPreviously"
            legend="Attend School Previously"
          >
            <Checkbox
              label="Yes"
              {...register("attendedPreviously", {
                // Unticked: the name is neither required nor sent.
                onChange: (event: { target: { checked: boolean } }) => {
                  if (!event.target.checked) {
                    setValue("previousSchoolName", "");
                    clearErrors("previousSchoolName");
                  }
                },
              })}
            />
          </FormFieldset>
          {attendedPreviously
            ? text("previousSchoolName", "Enter Previous School Name", {
                required: true,
              })
            : null}
        </div>
        {text("placeOfBirth", "Place Of Birth")}
        {text("nationality", "Student Nationality")}
        {text("spokenLanguage", "Student Spoken Language At Home")}
        {text("residenceAddress", "Residence Address")}
        {text("documentName", "Enter Document Name")}
        <FormField
          id="document"
          label="Document"
          error={errors.document?.message}
        >
          {(field) => (
            <Controller
              control={control}
              name="document"
              render={({ field: { value, onChange, onBlur } }) => (
                <FileField
                  {...field}
                  kind="document"
                  name="document"
                  label="Document"
                  accept={ADMISSION_DOCUMENT_ACCEPT}
                  value={value}
                  onChange={(file) => {
                    onChange(file);
                    void trigger(["document", "documentName"]);
                  }}
                  onBlur={onBlur}
                  onRemove={() => {
                    onChange(undefined);
                    void trigger(["document", "documentName"]);
                  }}
                />
              )}
            />
          )}
        </FormField>
        {text("guardianName", "Enter Guardian Name", { required: true })}
        {text("guardianPhone", "Enter Guardian Phone", {
          required: true,
          type: "tel",
        })}
        {image("guardianImage")}
        {text("guardianProfession", "Guardian Profession")}
        {text("fatherName", "Father Name")}
        {text("fatherPhone", "Father Phone", { type: "tel" })}
        {text("fatherNationality", "Father Nationality")}
        {image("fatherImage")}
        {text("fatherProfession", "Father Profession")}
        {text("motherName", "Mother Name")}
        {text("motherPhone", "Enter Mother Phone", { type: "tel" })}
        {image("motherImage")}
        {text("motherProfession", "Mother Profession")}
      </div>

      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        SUBMIT
      </Button>
    </form>
  );
}
