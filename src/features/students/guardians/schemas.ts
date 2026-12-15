// A-54 Parent Create / Edit form (Guardian Create.png). The same schema runs
// in the form and again in the server action; the saved values are the
// parsed ones. Async, for the image checks: run it with parseAsync.
import * as z from "zod";
import { optionalImageSchema } from "@/lib/file-type";
import { statusSchema, type RecordStatusValue } from "@/lib/record";
import {
  GUARDIAN_TEXT_FIELDS,
  isValidPhone,
  tooLong,
  type GuardianImageField,
  type GuardianTextField,
} from "./rules";

export const GUARDIAN_MESSAGES = {
  nameRequired: "Guardian Name is required",
  phoneRequired: "Guardian Mobile is required",
  phoneInvalid: "Enter a valid mobile number",
  phoneTaken: "A guardian with this mobile number already exists",
  emailInvalid: "Enter a valid email address",
  hasStudents: "This guardian has students and can't be deleted.",
} as const;

const M = GUARDIAN_MESSAGES;
const EMAIL = z.email();

function maxOf(field: GuardianTextField) {
  return GUARDIAN_TEXT_FIELDS[field].max;
}

/** A required text field: trimmed, not empty, not too long. */
function requiredText(field: GuardianTextField, required: string) {
  return z
    .string({ error: required })
    .trim()
    .min(1, { error: required, abort: true })
    .max(maxOf(field), tooLong(field));
}

/** An optional text field: trimmed; left empty, it is saved as NULL. */
function optionalText(field: GuardianTextField) {
  return z
    .string()
    .trim()
    .max(maxOf(field), tooLong(field))
    .optional()
    .transform((value) => value || null);
}

/** The father's or mother's mobile: optional, but a valid number if given. */
function optionalPhone() {
  return z
    .string()
    .trim()
    .refine((value) => value === "" || isValidPhone(value), {
      error: M.phoneInvalid,
    })
    .optional()
    .transform((value) => value || null);
}

export const guardianSchema = z.object({
  fatherName: optionalText("fatherName"),
  fatherPhone: optionalPhone(),
  fatherProfession: optionalText("fatherProfession"),
  fatherImage: optionalImageSchema,
  motherName: optionalText("motherName"),
  motherPhone: optionalPhone(),
  motherProfession: optionalText("motherProfession"),
  motherImage: optionalImageSchema,
  fatherNationality: optionalText("fatherNationality"),
  fatherIdNumber: optionalText("fatherIdNumber"),
  motherIdNumber: optionalText("motherIdNumber"),
  status: statusSchema,
  name: requiredText("name", M.nameRequired),
  // Stored as typed; the server adds its digits (phone_digits, unique).
  phone: z
    .string({ error: M.phoneRequired })
    .trim()
    .min(1, { error: M.phoneRequired, abort: true })
    .refine(isValidPhone, { error: M.phoneInvalid }),
  profession: optionalText("profession"),
  image: optionalImageSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(maxOf("email"), { error: tooLong("email"), abort: true })
    .refine((value) => value === "" || EMAIL.safeParse(value).success, {
      error: M.emailInvalid,
    })
    .optional()
    .transform((value) => value || null),
  address: optionalText("address"),
  relation: optionalText("relation"),
  position: optionalText("position"),
  placeOfWork: optionalText("placeOfWork"),
});

export type GuardianInput = z.input<typeof guardianSchema>;
export type GuardianValues = z.output<typeof guardianSchema>;

/** Every field the form sends, in the form's order. */
export const GUARDIAN_FORM_FIELDS = Object.keys(
  guardianSchema.shape,
) as (keyof GuardianInput)[];

/**
 * The parsed form as the FormData the server action takes: files can only
 * travel in a FormData. Empty fields and unchosen images are left out.
 */
export function toGuardianFormData(values: GuardianValues): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value instanceof File) data.append(key, value);
    else if (typeof value === "string") data.append(key, value);
  }
  return data;
}

/**
 * The server action's FormData as the schema's input: only the form's own
 * fields, each as sent (a string, or a file). The schema decides the rest.
 */
export function guardianInputFrom(data: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of GUARDIAN_FORM_FIELDS) {
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
  return input;
}

/**
 * A student of this guardian, as the Childs column lists them ("Student
 * Name - Admission No"). The Students module fills these in.
 */
export type GuardianChild = { name: string; admissionNo: string };

/** A row of the Parent List (Guardian List.png). */
export type GuardianRow = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  placeOfWork: string | null;
  position: string | null;
  address: string | null;
  status: RecordStatusValue;
  imageFileId: number | null;
  children: GuardianChild[];
};

type TextValues = {
  [K in Exclude<GuardianTextField, "name" | "phone">]: string | null;
};

/** A guardian as the edit page loads it: every field, and its photos' ids. */
export type GuardianRecord = TextValues & {
  id: number;
  name: string;
  phone: string;
  status: RecordStatusValue;
} & Record<`${GuardianImageField}FileId`, number | null>;

/** The edit page's photo ids, keyed by the form's image field. */
export function currentImageIds(
  guardian: GuardianRecord,
): Record<GuardianImageField, number | null> {
  return {
    image: guardian.imageFileId,
    fatherImage: guardian.fatherImageFileId,
    motherImage: guardian.motherImageFileId,
  };
}
