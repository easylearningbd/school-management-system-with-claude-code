"use client";

import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Select } from "@/components/ui/select";

// The Class and Section selects of every form that picks a class-section
// (CLAUDE.md §6). Sections are only those linked to the class in Class
// Setup (BR-A1): the page loads each class with its sections once, so
// choosing a class needs no request. Section stays disabled until a class is
// chosen, and choosing another class clears it.

/** A class and the sections it offers, as the server loads them. */
export type ClassSectionChoice = {
  id: number;
  label: string;
  sections: { id: number; label: string }[];
};

type ClassSectionSelectProps<
  T extends FieldValues,
  Transformed extends FieldValues,
> = {
  control: Control<T, unknown, Transformed>;
  /**
   * The form's class and section fields: select values, "" for none (a
   * schema may also accept the parsed number back).
   */
  classField: FieldPathByValue<T, string | number>;
  sectionField: FieldPathByValue<T, string | number>;
  choices: readonly ClassSectionChoice[];
  classError?: string;
  sectionError?: string;
  /** Under Class, e.g. when there is no class to choose. */
  classHint?: string;
  /** After the user picks a class (the section is then "") or a section. */
  onPairChange?: (classId: string, sectionId: string) => void;
  /** Both read-only, e.g. a homework that students have submitted. */
  disabled?: boolean;
  /** "Select Class" and "Select Section" where the design says so. */
  classLabel?: string;
  sectionLabel?: string;
  /** Without the required mark, for optional filters (Fees Collect). */
  required?: boolean;
};

export function ClassSectionSelect<
  T extends FieldValues,
  Transformed extends FieldValues,
>({
  control,
  classField,
  sectionField,
  choices,
  classError,
  sectionError,
  classHint,
  onPairChange,
  disabled = false,
  classLabel = "Class",
  sectionLabel = "Section",
  required = true,
}: ClassSectionSelectProps<T, Transformed>) {
  const { field: classCtl } = useController({ control, name: classField });
  const { field: sectionCtl } = useController({ control, name: sectionField });
  const classValue = String(classCtl.value);
  const sections =
    choices.find((choice) => String(choice.id) === classValue)?.sections ?? [];

  return (
    <>
      <FormField
        id={classField}
        label={classLabel}
        required={required}
        error={classError}
        hint={classHint}
      >
        {(field) => (
          <Select
            {...field}
            ref={classCtl.ref}
            name={classCtl.name}
            value={classValue}
            disabled={disabled}
            onBlur={classCtl.onBlur}
            onChange={(event) => {
              classCtl.onChange(event.target.value);
              // Another class has other sections.
              sectionCtl.onChange("");
              onPairChange?.(event.target.value, "");
            }}
          >
            <option value="">Select Class</option>
            {choices.map((choice) => (
              <option key={choice.id} value={String(choice.id)}>
                {choice.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        id={sectionField}
        label={sectionLabel}
        required={required}
        error={sectionError}
      >
        {(field) => (
          <Select
            {...field}
            ref={sectionCtl.ref}
            name={sectionCtl.name}
            value={String(sectionCtl.value)}
            disabled={disabled || classValue === ""}
            onBlur={sectionCtl.onBlur}
            onChange={(event) => {
              sectionCtl.onChange(event.target.value);
              onPairChange?.(classValue, event.target.value);
            }}
          >
            <option value="">Select Section</option>
            {sections.map((section) => (
              <option key={section.id} value={String(section.id)}>
                {section.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
    </>
  );
}
