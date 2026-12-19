// P-03 Online Admission (onlineadmission.png). The same schema runs in the
// form and again in the server action; the saved values are the parsed
// ones. The form sends FormData (a file can only travel so), and every field
// also accepts its own output. Async (the files' content checks): run it
// with parseAsync / safeParseAsync.
import * as z from "zod";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { dateOfBirthProblem, isIsoDate } from "@/features/profile/rules";
import { isValidPhone } from "@/features/students/guardians/rules";
import { GENDERS, RELIGIONS } from "@/features/students/students/rules";
import {
  optionalAdmissionDocumentSchema,
  optionalImageSchema,
} from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import { recordIdSchema } from "@/lib/record";
import {
  ADMISSION_MESSAGES as M,
  ADMISSION_TEXT_FIELDS,
  type AdmissionTextField,
  required,
  tooLong,
} from "./rules";

const EMAIL = z.email();

/** A required text field: trimmed, not empty, not too long. */
function requiredText(field: AdmissionTextField) {
  const message = required(ADMISSION_TEXT_FIELDS[field].label);
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(ADMISSION_TEXT_FIELDS[field].max, { error: tooLong(field) });
}

/** An optional text field: trimmed; left empty, it is saved as NULL. */
function optionalText(field: AdmissionTextField) {
  return z
    .string()
    .trim()
    .max(ADMISSION_TEXT_FIELDS[field].max, { error: tooLong(field) })
    .optional()
    .transform((value) => value || null);
}

/** Father or Mother Phone: optional, a valid number if given. */
function optionalPhone(field: "fatherPhone" | "motherPhone") {
  return z
    .string()
    .trim()
    .max(ADMISSION_TEXT_FIELDS[field].max, { error: tooLong(field) })
    .refine((value) => value === "" || isValidPhone(value), {
      error: M.phoneInvalid,
    })
    .optional()
    .transform((value) => value || null);
}

/** A select's value ("12") as a record id; `message` when nothing is chosen. */
function requiredId(message: string) {
  return z
    .union([z.string(), z.number()], { error: message })
    .transform((value) => String(value).trim())
    .refine((value) => value !== "", { error: message })
    .transform(Number)
    .refine((id) => recordIdSchema.safeParse(id).success, {
      error: M.choiceInvalid,
    });
}

/** An optional select: "" is none (NULL). */
function optionalId() {
  return z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      const text = value === undefined ? "" : String(value).trim();
      return text === "" ? null : Number(text);
    })
    .refine((id) => id === null || recordIdSchema.safeParse(id).success, {
      error: M.choiceInvalid,
    });
}

/**
 * One of a fixed list (Gender, Religion). The select starts at "" (its
 * placeholder), which is refused with `message`.
 */
function requiredChoice<const T extends readonly [string, ...string[]]>(
  values: T,
  message: string,
) {
  return z
    .union([z.enum(values), z.literal("")], { error: message })
    .transform((value, ctx): T[number] => {
      if (value === "") {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return value;
    });
}

const fields = {
  firstName: requiredText("firstName"),
  lastName: requiredText("lastName"),
  email: z
    .string({ error: M.emailInvalid })
    .trim()
    .toLowerCase()
    .max(ADMISSION_TEXT_FIELDS.email.max, { error: tooLong("email") })
    .refine((value) => EMAIL.safeParse(value).success, {
      error: M.emailInvalid,
    }),
  dateOfBirth: z
    .string({ error: M.dateOfBirthRequired })
    .trim()
    .min(1, { error: M.dateOfBirthRequired })
    .refine(isIsoDate, { error: M.dateInvalid })
    .superRefine((value, ctx) => {
      if (!isIsoDate(value)) return;
      // School time (BR-G6): the same day on the visitor's browser and the
      // server, wherever either is.
      const problem = dateOfBirthProblem(value, todayAtSchool());
      if (problem === "not-past") {
        ctx.addIssue({ code: "custom", message: M.dateOfBirthNotPast });
      } else if (problem === "too-early") {
        ctx.addIssue({ code: "custom", message: M.dateOfBirthTooEarly });
      }
    }),
  studentImage: optionalImageSchema,
  sessionId: requiredId(M.selectSession),
  classId: requiredId(M.selectClass),
  sectionId: requiredId(M.selectSection),
  shiftId: optionalId(),
  gender: requiredChoice(GENDERS, M.selectGender),
  religion: requiredChoice(RELIGIONS, M.selectReligion),
  attendedPreviously: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((value) => value === true || value === "true"),
  previousSchoolName: optionalText("previousSchoolName"),
  placeOfBirth: optionalText("placeOfBirth"),
  nationality: optionalText("nationality"),
  spokenLanguage: optionalText("spokenLanguage"),
  residenceAddress: optionalText("residenceAddress"),
  documentName: optionalText("documentName"),
  document: optionalAdmissionDocumentSchema,
  guardianName: requiredText("guardianName"),
  guardianPhone: z
    .string({ error: M.phoneInvalid })
    .trim()
    .max(ADMISSION_TEXT_FIELDS.guardianPhone.max, {
      error: tooLong("guardianPhone"),
    })
    .refine(isValidPhone, { error: M.phoneInvalid }),
  guardianImage: optionalImageSchema,
  guardianProfession: optionalText("guardianProfession"),
  fatherName: optionalText("fatherName"),
  fatherPhone: optionalPhone("fatherPhone"),
  fatherNationality: optionalText("fatherNationality"),
  fatherImage: optionalImageSchema,
  fatherProfession: optionalText("fatherProfession"),
  motherName: optionalText("motherName"),
  motherPhone: optionalPhone("motherPhone"),
  motherImage: optionalImageSchema,
  motherProfession: optionalText("motherProfession"),
};

/**
 * The form's schema. The checks across fields run even when a field already
 * failed, so one submit shows every problem; each reads only values that are
 * what it expects. Previous School Name is required, and kept, only when
 * "Yes" is ticked; Document Name and the document come together or not at
 * all.
 */
export const admissionSchema = z
  .object(fields)
  .superRefine(
    (data, ctx) => {
      const add = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });
      if (data.attendedPreviously === true && !data.previousSchoolName) {
        add("previousSchoolName", required("Previous School Name"));
      }
      const hasName =
        typeof data.documentName === "string" && data.documentName !== "";
      const hasFile = data.document instanceof File;
      if (hasName && !hasFile) add("document", M.documentFileRequired);
      if (hasFile && !hasName) add("documentName", M.documentNameRequired);
    },
    { when: () => true },
  )
  .transform((data) => ({
    ...data,
    previousSchoolName: data.attendedPreviously
      ? data.previousSchoolName
      : null,
  }));

export type AdmissionInput = z.input<typeof admissionSchema>;
export type AdmissionValues = z.output<typeof admissionSchema>;

/** Every field, in the form's order (for focusing the first message). */
export const ADMISSION_FORM_FIELDS = Object.keys(
  fields,
) as (keyof AdmissionInput & string)[];

/**
 * Parsed form values as the FormData the action takes: files can only
 * travel in a FormData. Empty fields and unchosen files are left out.
 */
export function toAdmissionFormData(values: AdmissionValues): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value instanceof File) data.append(key, value);
    else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      data.append(key, String(value));
    }
  }
  return data;
}

/**
 * The action's FormData as the schema's input: only the form's own fields,
 * each as sent (a string, or a file). The schema decides the rest.
 */
export function admissionInputFrom(data: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of ADMISSION_FORM_FIELDS) {
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
  return input;
}

/** One choice of a select. */
export type AdmissionChoice = { id: number; label: string };

/**
 * What the form offers, loaded on the server (no public API): the sessions
 * open for admission, the classes with their sections (Class Setup), and
 * the active shifts.
 */
export type AdmissionChoices = {
  sessions: AdmissionChoice[];
  classes: ClassSectionChoice[];
  shifts: AdmissionChoice[];
};
