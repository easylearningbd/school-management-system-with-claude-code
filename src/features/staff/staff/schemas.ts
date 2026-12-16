// A-48 Create Staff / Edit Staff (Staff Add 2.png). The same schema runs in
// the form and again in the server action; the saved values are the parsed
// ones. Async, for the file checks: run it with parseAsync.
import * as z from "zod";
import { customPasswordErrors, PASSWORD_MODES } from "@/features/auth/schemas";
import { dateOfBirthProblem, isIsoDate } from "@/features/profile/rules";
import { isValidPhone } from "@/features/students/guardians/rules";
import { GENDERS, type GenderValue } from "@/features/students/students/rules";
import type { FieldErrors } from "@/lib/action-result";
import { optionalDocumentSchema, optionalImageSchema } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import {
  recordIdSchema,
  statusSchema,
  type RecordStatusValue,
} from "@/lib/record";
import {
  DOCUMENT_NAME_MAX,
  documentField,
  MARITAL_STATUSES,
  required,
  salaryProblem,
  saveFilesProblem,
  STAFF_CODE_PATTERN,
  STAFF_MESSAGES,
  STAFF_ROLES,
  STAFF_TEXT_FIELDS,
  tooLong,
  type MaritalStatusValue,
  type StaffTextField,
} from "./rules";

const M = STAFF_MESSAGES;
const EMAIL = z.email();

/** A required text field: trimmed, not empty, not too long. */
function requiredText(field: StaffTextField) {
  const message = required(STAFF_TEXT_FIELDS[field].label);
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(STAFF_TEXT_FIELDS[field].max, tooLong(field));
}

/** An optional text field: trimmed; left empty, it is saved as NULL. */
function optionalText(field: StaffTextField) {
  return z
    .string()
    .trim()
    .max(STAFF_TEXT_FIELDS[field].max, tooLong(field))
    .optional()
    .transform((value) => value || null);
}

/** A select's value ("12") as a record id; `message` when nothing is chosen. */
function requiredId(message: string) {
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .transform(Number)
    .refine((id) => recordIdSchema.safeParse(id).success, {
      error: M.choiceInvalid,
    });
}

/** A "YYYY-MM-DD" date that may be left empty (NULL). */
function optionalDate() {
  return z
    .string()
    .trim()
    .refine((value) => value === "" || isIsoDate(value), {
      error: M.dateInvalid,
    })
    .optional()
    .transform((value) => value || null);
}

const documentRowSchema = z.object({
  name: z.string().trim().max(DOCUMENT_NAME_MAX, M.documentNameTooLong),
  file: optionalDocumentSchema,
});

const fields = {
  // Basic Information
  staffCode: requiredText("staffCode").regex(STAFF_CODE_PATTERN, {
    error: M.staffCodeInvalid,
  }),
  // BR-P7: Teacher only. The server never reads it (staffInputFrom).
  role: z
    .union([z.enum(STAFF_ROLES), z.literal("")], { error: M.choiceInvalid })
    .refine((value) => value !== "", { error: required("Role") }),
  designationId: requiredId(required("Designation")),
  departmentId: requiredId(required("Department")),
  firstName: requiredText("firstName"),
  lastName: optionalText("lastName"),
  fatherName: optionalText("fatherName"),
  motherName: optionalText("motherName"),
  // "Select Gender" is "": required.
  gender: z
    .union([z.enum(GENDERS), z.literal("")], { error: required("Gender") })
    .transform((value, ctx) => {
      if (value !== "") return value;
      ctx.addIssue({ code: "custom", message: required("Gender") });
      return z.NEVER;
    }),
  dateOfBirth: z
    .string({ error: required("Date Of Birth") })
    .trim()
    .min(1, { error: required("Date Of Birth") })
    .refine(isIsoDate, { error: M.dateInvalid }),
  joiningDate: optionalDate(),
  maritalStatus: z
    .union([z.enum(MARITAL_STATUSES), z.literal("")], {
      error: M.choiceInvalid,
    })
    .optional()
    .transform((value) => (value ? value : null)),
  status: statusSchema,
  image: optionalImageSchema,
  /** Edit: delete the saved photo (unless a new one is chosen). */
  removeImage: z.boolean(),
  // Contact Information
  email: requiredText("email")
    .toLowerCase()
    .refine((value) => EMAIL.safeParse(value).success, {
      error: M.emailInvalid,
    }),
  phone: requiredText("phone").refine(isValidPhone, { error: M.phoneInvalid }),
  emergencyContact: z
    .string()
    .trim()
    .max(STAFF_TEXT_FIELDS.emergencyContact.max, tooLong("emergencyContact"))
    .refine((value) => value === "" || isValidPhone(value), {
      error: M.phoneInvalid,
    })
    .optional()
    .transform((value) => value || null),
  // Kept as text: Prisma stores it as a Decimal, never through a float.
  basicSalary: z
    .string({ error: required("Basic Salary") })
    .trim()
    .superRefine((value, ctx) => {
      const problem = salaryProblem(value);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  currentAddress: optionalText("currentAddress"),
  permanentAddress: optionalText("permanentAddress"),
  // Account Information (create only; the edit form leaves the password)
  passwordMode: z.enum(PASSWORD_MODES, { error: M.choiceInvalid }),
  // Never trimmed: spaces can be part of a password.
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
  // Upload Documents: new rows. A row left wholly empty is ignored.
  documents: z
    .array(documentRowSchema)
    .max(50, { error: M.tooManyDocuments })
    .transform((rows) =>
      rows.filter((row) => row.name !== "" || row.file !== undefined),
    ),
  /** Edit: the saved documents to delete. */
  removeDocumentIds: z.array(recordIdSchema).max(500),
};

export type StaffFormMode = "create" | "edit";

/**
 * The form's schema. Create also checks a custom password. The checks
 * across fields run even when a field already failed, so one submit shows
 * every problem; each looks only at values that are what it expects.
 */
export function staffSchema(mode: StaffFormMode) {
  return z.object(fields).superRefine(
    (data, ctx) => {
      const add = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });

      checkDates(data, add);
      if (mode === "create" && data.passwordMode === "CUSTOM") {
        const errors = customPasswordErrors(
          data.password ?? "",
          data.confirmPassword ?? "",
        );
        if (errors.password) add(["password"], errors.password);
        if (errors.confirmPassword) {
          add(["confirmPassword"], errors.confirmPassword);
        }
      }
      checkDocuments(data, add);
    },
    { when: () => true },
  );
}

type Add = (path: (string | number)[], message: string) => void;
type Parsed = z.output<z.ZodObject<typeof fields>>;

function checkDates(data: Parsed, add: Add): void {
  const birth = typeof data.dateOfBirth === "string" ? data.dateOfBirth : "";
  if (!isIsoDate(birth)) return;
  const problem = dateOfBirthProblem(birth, todayAtSchool());
  if (problem === "not-past") add(["dateOfBirth"], M.dateOfBirthNotPast);
  if (problem === "too-early") add(["dateOfBirth"], M.dateOfBirthTooEarly);
  const joining = typeof data.joiningDate === "string" ? data.joiningDate : "";
  if (isIsoDate(joining) && joining <= birth) {
    add(["joiningDate"], M.joiningBeforeBirth);
  }
}

function checkDocuments(data: Parsed, add: Add): void {
  const rows = Array.isArray(data.documents) ? data.documents : [];
  rows.forEach((row, index) => {
    if (row.name === "" && row.file !== undefined) {
      add(["documents", index, "name"], M.documentNameRequired);
    }
    if (row.name !== "" && row.file === undefined) {
      add(["documents", index, "file"], M.documentFileRequired);
    }
  });
  const problem = saveFilesProblem(rows.length, [
    data.image instanceof File ? data.image : null,
    ...rows.map((row) => row.file),
  ]);
  if (problem) add(["documents"], problem);
}

export type StaffInput = z.input<ReturnType<typeof staffSchema>>;
export type StaffValues = z.output<ReturnType<typeof staffSchema>>;

/** Every top-level field, in the form's order (for focusing a message). */
export const STAFF_FORM_FIELDS = Object.keys(fields) as (keyof StaffInput)[];

/**
 * The schema's messages per field, document rows included
 * ("documents.1.name"); a message about the documents as a whole is under
 * "documents".
 */
export function staffFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const [firstKey, index, field] = issue.path;
    const key =
      firstKey === "documents" &&
      typeof index === "number" &&
      (field === "name" || field === "file")
        ? documentField(index, field)
        : String(firstKey ?? "form");
    if (!(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/** A form field's value as FormData carries it. */
function appendValue(data: FormData, key: string, value: unknown): void {
  if (value instanceof File) data.append(key, value);
  else if (typeof value === "string") data.append(key, value);
  else if (typeof value === "number") data.append(key, String(value));
  else if (typeof value === "boolean") data.append(key, String(value));
}

/**
 * The parsed form as the FormData the server action takes: files can only
 * travel in a FormData. Empty values and unchosen files are left out;
 * document rows go as "documents.0.name" / "documents.0.file".
 */
export function toStaffFormData(values: StaffValues): FormData {
  const data = new FormData();
  const skipped = new Set<string>(["documents", "removeDocumentIds"]);
  for (const [key, value] of Object.entries(values)) {
    if (!skipped.has(key)) appendValue(data, key, value);
  }
  values.documents.forEach((row, index) => {
    data.append(documentField(index, "name"), row.name);
    if (row.file) data.append(documentField(index, "file"), row.file);
  });
  for (const id of values.removeDocumentIds) {
    data.append("removeDocumentIds", String(id));
  }
  return data;
}

/** More rows than any form sends: the schema refuses past its own limit. */
const MAX_DOCUMENT_ROWS = 60;

/**
 * The server action's FormData as the schema's input: only the form's own
 * fields, each as sent. The role is never read from the request (BR-P7):
 * whatever it says, the input is Teacher, the only staff role.
 */
export function staffInputFrom(data: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of STAFF_FORM_FIELDS) {
    if (key === "documents" || key === "removeDocumentIds") continue;
    if (key === "removeImage") {
      input[key] = data.get(key) === "true";
      continue;
    }
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
  input.role = STAFF_ROLES[0];
  const rows: { name: unknown; file: unknown }[] = [];
  for (let index = 0; index < MAX_DOCUMENT_ROWS; index += 1) {
    const name = data.get(documentField(index, "name"));
    const file = data.get(documentField(index, "file"));
    if (name === null && file === null) break;
    rows.push({ name: name ?? "", file: file ?? undefined });
  }
  input.documents = rows;
  input.removeDocumentIds = data
    .getAll("removeDocumentIds")
    .map((value) => (typeof value === "string" ? Number(value) : NaN));
  return input;
}

/** A choice of a select: its id and label ("Science (Inactive)"). */
export type StaffChoice = { id: number; label: string };

/** What the form's selects offer (the saved choices kept on edit). */
export type StaffFormOptions = {
  designations: StaffChoice[];
  departments: StaffChoice[];
};

/** A saved file the edit page shows: its id and the name it was sent with. */
export type SavedFile = { id: number; name: string };

/** A saved document of the staff member: its row id, name and file. */
export type SavedDocument = { id: number; name: string; file: SavedFile };

/**
 * A teacher as the edit page loads them. Without a staff row (a teacher
 * made by the seed), the name, email, phone and date of birth come from the
 * user row, and saving creates the staff row.
 */
export type StaffRecord = {
  userId: string;
  hasStaffRow: boolean;
  staffCode: string;
  designationId: number | null;
  departmentId: number | null;
  firstName: string;
  lastName: string | null;
  fatherName: string | null;
  motherName: string | null;
  gender: GenderValue | null;
  /** "1990-04-04", or "" when unknown. */
  dateOfBirth: string;
  joiningDate: string | null;
  maritalStatus: MaritalStatusValue | null;
  status: RecordStatusValue;
  image: SavedFile | null;
  email: string;
  phone: string | null;
  emergencyContact: string | null;
  /** "12500.00", as the Decimal column gives it. */
  basicSalary: string;
  currentAddress: string | null;
  permanentAddress: string | null;
  documents: SavedDocument[];
};

/** A row of the Staff list (Staff 2.png); keyed by the user id. */
export type StaffRow = {
  id: string;
  name: string;
  /** null for a teacher without a staff row: shown "—". */
  staffCode: string | null;
  imageFileId: number | null;
  departmentName: string | null;
  designationName: string | null;
  email: string;
  phone: string | null;
  status: RecordStatusValue;
};
