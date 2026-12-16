// A-32 Student Create / Student Edit (Student Create 2.png, Student
// Edit.png). The same schema runs in the form and again in the server
// action; the saved values are the parsed ones. Async, for the file checks:
// run it with parseAsync.
import * as z from "zod";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { isValidUsername } from "@/features/auth/rules";
import { passwordSchema } from "@/features/auth/schemas";
import { dateOfBirthProblem, isIsoDate } from "@/features/profile/rules";
import type { FieldErrors } from "@/lib/action-result";
import { optionalDocumentSchema, optionalImageSchema } from "@/lib/file-type";
import { todayAtSchool } from "@/lib/format";
import {
  recordIdSchema,
  statusSchema,
  type RecordStatusValue,
} from "@/lib/record";
import { isValidPhone } from "../guardians/rules";
import {
  ADMISSION_NO_PATTERN,
  BLOOD_GROUPS,
  DOCUMENT_NAME_MAX,
  documentField,
  GENDERS,
  PASSWORD_MODES,
  RANK_MAX,
  RANK_MIN,
  RELIGIONS,
  required,
  ROLL_NO_MAX,
  ROLL_NO_MIN,
  saveFilesProblem,
  SIBLINGS_MAX,
  SIBLINGS_MIN,
  STUDENT_MESSAGES,
  STUDENT_TEXT_FIELDS,
  tooLong,
  type GenderValue,
  type StudentTextField,
} from "./rules";

const M = STUDENT_MESSAGES;
const EMAIL = z.email();

/** A required text field: trimmed, not empty, not too long. */
function requiredText(field: StudentTextField) {
  const message = required(STUDENT_TEXT_FIELDS[field].label);
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(STUDENT_TEXT_FIELDS[field].max, tooLong(field));
}

/** An optional text field: trimmed; left empty, it is saved as NULL. */
function optionalText(field: StudentTextField) {
  return z
    .string()
    .trim()
    .max(STUDENT_TEXT_FIELDS[field].max, tooLong(field))
    .optional()
    .transform((value) => value || null);
}

/** Mobile or Emergency Contact: optional, a valid number if given. */
function optionalPhone(field: "mobile" | "emergencyContact") {
  return z
    .string()
    .trim()
    .max(STUDENT_TEXT_FIELDS[field].max, {
      error: tooLong(field),
    })
    .refine((value) => value === "" || isValidPhone(value), {
      error: M.phoneInvalid,
    })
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

/** An optional select: "" is none (NULL). */
function optionalId() {
  return z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? Number(value) : null))
    .refine((id) => id === null || recordIdSchema.safeParse(id).success, {
      error: M.choiceInvalid,
    });
}

/** One of a fixed list, or "" for none (NULL). */
function optionalChoice<const T extends readonly [string, ...string[]]>(
  values: T,
) {
  return z
    .union([z.enum(values), z.literal("")], { error: M.choiceInvalid })
    .optional()
    .transform((value) => (value ? value : null));
}

/** A whole number typed in a text box, from `min` to `max`. */
function wholeNumber(label: string, min: number, max: number, wrong: string) {
  return z
    .string({ error: required(label) })
    .trim()
    .min(1, { error: required(label) })
    .refine((value) => /^\d{1,5}$/.test(value), {
      error: wrong,
    })
    .transform(Number)
    .refine((value) => value >= min && value <= max, { error: wrong });
}

/** A required "YYYY-MM-DD" date. */
function requiredDate(label: string) {
  return z
    .string({ error: required(label) })
    .trim()
    .min(1, { error: required(label) })
    .refine(isIsoDate, { error: M.dateInvalid });
}

const documentRowSchema = z.object({
  name: z.string().trim().max(DOCUMENT_NAME_MAX, M.documentNameTooLong),
  file: optionalDocumentSchema,
});

const fields = {
  // Basic Information
  admissionNo: requiredText("admissionNo").regex(ADMISSION_NO_PATTERN, {
    error: M.admissionNoInvalid,
  }),
  rollNo: wholeNumber("Roll No", ROLL_NO_MIN, ROLL_NO_MAX, M.rollNoInvalid),
  firstName: requiredText("firstName"),
  lastName: requiredText("lastName"),
  arabicName: optionalText("arabicName"),
  dateOfBirth: requiredDate("Date Of Birth"),
  gender: optionalChoice(GENDERS),
  religion: optionalChoice(RELIGIONS),
  bloodGroup: optionalChoice(BLOOD_GROUPS),
  studentCategoryId: optionalId(),
  status: statusSchema,
  image: optionalImageSchema,
  /** Edit: delete the saved photo (unless a new one is chosen). */
  removeImage: z.boolean(),
  // Academic Information
  departmentId: requiredId(required("Department")),
  classId: requiredId(required("Class")),
  sectionId: requiredId(required("Section")),
  shiftId: optionalId(),
  admissionDate: requiredDate("Admission Date"),
  attendedPreviously: z.boolean(),
  previousSchoolInfo: optionalText("previousSchoolInfo"),
  previousSchoolFile: optionalDocumentSchema,
  /** Edit: delete the saved previous-school document. */
  removePreviousSchoolFile: z.boolean(),
  // Guardian
  guardianId: requiredId(M.guardianRequired),
  // Contact Information
  mobile: optionalPhone("mobile"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(STUDENT_TEXT_FIELDS.email.max, {
      error: tooLong("email"),
    })
    .refine((value) => value === "" || EMAIL.safeParse(value).success, {
      error: M.emailInvalid,
    })
    .optional()
    .transform((value) => value || null),
  residenceAddress: optionalText("residenceAddress"),
  emergencyContact: optionalPhone("emergencyContact"),
  // Other Information
  placeOfBirth: optionalText("placeOfBirth"),
  nationality: optionalText("nationality"),
  cprNumber: optionalText("cprNumber"),
  spokenLanguage: optionalText("spokenLanguage"),
  idCertificate: optionalText("idCertificate"),
  healthStatus: optionalText("healthStatus"),
  rankInFamily: wholeNumber(
    "Rank In Family",
    RANK_MIN,
    RANK_MAX,
    M.rankInvalid,
  ),
  siblingsCount: wholeNumber(
    "Number Of Brothers/sisters",
    SIBLINGS_MIN,
    SIBLINGS_MAX,
    M.siblingsInvalid,
  ),
  // Account Information (create only; the edit form leaves them as they are)
  username: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || isValidUsername(value), {
      error: M.usernameInvalid,
    }),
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

export type StudentFormMode = "create" | "edit";

/**
 * The form's schema. Create also checks the account: a username (or an
 * Admission No long enough to be one) and a custom password. The checks
 * across fields run even when a field already failed, so one submit shows
 * every problem; each looks only at values that are what it expects. (So no
 * field uses `abort`: Zod skips these checks after an aborted field. Only a
 * field's first message is shown anyway.)
 */
export function studentSchema(mode: StudentFormMode) {
  return z.object(fields).superRefine(
    (data, ctx) => {
      const add = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });

      checkDates(data, add);
      if (mode === "create") checkAccount(data, add);
      checkDocuments(data, add);
    },
    { when: () => true },
  );
}

type Add = (path: (string | number)[], message: string) => void;
type Parsed = z.output<z.ZodObject<typeof fields>>;

function checkDates(data: Parsed, add: Add): void {
  const today = todayAtSchool();
  const birth = typeof data.dateOfBirth === "string" ? data.dateOfBirth : "";
  if (isIsoDate(birth)) {
    const problem = dateOfBirthProblem(birth, today);
    if (problem === "not-past") add(["dateOfBirth"], M.dateOfBirthNotPast);
    if (problem === "too-early") add(["dateOfBirth"], M.dateOfBirthTooEarly);
  }
  const admission =
    typeof data.admissionDate === "string" ? data.admissionDate : "";
  if (isIsoDate(admission)) {
    if (admission > today) add(["admissionDate"], M.admissionDateFuture);
    else if (isIsoDate(birth) && admission < birth) {
      add(["admissionDate"], M.admissionDateBeforeBirth);
    }
  }
}

function checkAccount(data: Parsed, add: Add): void {
  // No username typed: the Admission No becomes it, so it must be long
  // enough. (Its characters are allowed in a username already.)
  if (
    data.username === null &&
    typeof data.admissionNo === "string" &&
    data.admissionNo !== "" &&
    !isValidUsername(data.admissionNo)
  ) {
    add(["username"], M.usernameFromAdmissionNo);
  }
  if (data.passwordMode !== "CUSTOM") return;
  const password = data.password ?? "";
  const confirm = data.confirmPassword ?? "";
  if (password === "") add(["password"], required("Password"));
  else {
    const policy = passwordSchema.safeParse(password);
    if (!policy.success) {
      add(["password"], policy.error.issues[0]?.message ?? M.choiceInvalid);
    }
  }
  if (confirm === "") add(["confirmPassword"], required("Confirm Password"));
  else if (password !== "" && confirm !== password) {
    add(["confirmPassword"], M.passwordsDoNotMatch);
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
    data.attendedPreviously && data.previousSchoolFile instanceof File
      ? data.previousSchoolFile
      : null,
    ...rows.map((row) => row.file),
  ]);
  if (problem) add(["documents"], problem);
}

export type StudentInput = z.input<ReturnType<typeof studentSchema>>;
export type StudentValues = z.output<ReturnType<typeof studentSchema>>;
export type DocumentRowInput = StudentInput["documents"][number];

/** Every top-level field, in the form's order (for focusing a message). */
export const STUDENT_FORM_FIELDS = Object.keys(
  fields,
) as (keyof StudentInput)[];

/**
 * The schema's messages per field, document rows included
 * ("documents.1.name"); a message about the documents as a whole is under
 * "documents".
 */
export function studentFieldErrors(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const [first, index, field] = issue.path;
    const key =
      first === "documents" &&
      typeof index === "number" &&
      (field === "name" || field === "file")
        ? documentField(index, field)
        : String(first ?? "form");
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
export function toStudentFormData(values: StudentValues): FormData {
  const data = new FormData();
  // Unticked, the previous school's details are cleared: none is sent.
  const skipped = new Set<string>(["documents", "removeDocumentIds"]);
  if (!values.attendedPreviously) {
    skipped.add("previousSchoolInfo").add("previousSchoolFile");
  }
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

const BOOLEAN_FIELDS = [
  "removeImage",
  "attendedPreviously",
  "removePreviousSchoolFile",
] as const;
/** More rows than any form sends: the schema refuses past its own limit. */
const MAX_DOCUMENT_ROWS = 60;

/**
 * The server action's FormData as the schema's input: only the form's own
 * fields, each as sent. The schema decides the rest.
 */
export function studentInputFrom(data: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const key of STUDENT_FORM_FIELDS) {
    if (key === "documents" || key === "removeDocumentIds") continue;
    if ((BOOLEAN_FIELDS as readonly string[]).includes(key)) {
      input[key] = data.get(key) === "true";
      continue;
    }
    const value = data.get(key);
    if (value !== null) input[key] = value;
  }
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

/** A choice of a select: its id and label ("David Foster (+1 312…)"). */
export type StudentChoice = { id: number; label: string };

/** What the form's selects offer (the student's own choices kept on edit). */
export type StudentFormOptions = {
  departments: StudentChoice[];
  classes: ClassSectionChoice[];
  shifts: StudentChoice[];
  categories: StudentChoice[];
  guardians: StudentChoice[];
};

/** A saved file the edit page shows: its id and the name it was sent with. */
export type SavedFile = { id: number; name: string };

/** A saved document of the student: its row id, name and file. */
export type SavedDocument = { id: number; name: string; file: SavedFile };

/** A student as the edit page loads it. */
export type StudentRecord = {
  id: number;
  admissionNo: string;
  firstName: string;
  lastName: string;
  arabicName: string | null;
  /** "2018-04-04". */
  dateOfBirth: string;
  gender: GenderValue | null;
  religion: string | null;
  bloodGroup: string | null;
  studentCategoryId: number | null;
  status: RecordStatusValue;
  image: SavedFile | null;
  /** NULL for a student saved before departments existed. */
  departmentId: number | null;
  /** The working session's enrollment, or null when not enrolled in it. */
  enrollment: {
    classId: number;
    sectionId: number;
    shiftId: number | null;
    rollNo: number;
  } | null;
  admissionDate: string;
  attendedPreviously: boolean;
  previousSchoolInfo: string | null;
  previousSchoolFile: SavedFile | null;
  guardianId: number;
  mobile: string | null;
  email: string | null;
  residenceAddress: string | null;
  emergencyContact: string | null;
  placeOfBirth: string | null;
  nationality: string | null;
  cprNumber: string | null;
  spokenLanguage: string | null;
  idCertificate: string | null;
  healthStatus: string | null;
  rankInFamily: number;
  siblingsCount: number;
  /** The login username as given ("ZZT-001"), read-only on edit. */
  username: string | null;
  documents: SavedDocument[];
};

/** Another student of the same guardian (Student Edit.png, Siblings). */
export type Sibling = {
  id: number;
  name: string;
  admissionNo: string;
  /** In the working session; null when not enrolled in it. */
  rollNo: number | null;
  className: string | null;
  /** Shown as "05 Dec 2026". */
  dateOfBirth: string;
  admissionDate: string;
  email: string | null;
  mobile: string | null;
};

/** A row of the Student List (Student List 2.png). */
export type StudentRow = {
  id: number;
  name: string;
  admissionNo: string;
  imageFileId: number | null;
  rollNo: number | null;
  departmentName: string | null;
  className: string | null;
  sectionName: string | null;
  guardianName: string;
  gender: GenderValue | null;
  mobile: string | null;
  status: RecordStatusValue;
};

/** The details page's header and top cards (A-55, T-18). */
export type StudentDetails = {
  id: number;
  name: string;
  admissionNo: string;
  imageFileId: number | null;
  /** In the working session; null when not enrolled in it. */
  enrollment: { className: string; sectionName: string; rollNo: number } | null;
  /** "03 Oct 2026". */
  admissionDate: string;
};

/** The Profile tab: Personal Details and Contact Details. */
export type StudentProfile = {
  name: string;
  admissionNo: string;
  /** "04 Apr 2018". */
  dateOfBirth: string;
  gender: GenderValue | null;
  department: string | null;
  mobile: string | null;
  email: string | null;
  nationality: string | null;
  placeOfBirth: string | null;
  address: string | null;
};

/** The Guardian tab: the student's guardian record (BR-P3). */
export type StudentGuardianDetails = {
  father: {
    name: string | null;
    phone: string | null;
    profession: string | null;
    nationality: string | null;
  };
  mother: {
    name: string | null;
    phone: string | null;
    profession: string | null;
  };
  guardian: {
    name: string;
    phone: string;
    email: string | null;
    relation: string | null;
    profession: string | null;
  };
};
