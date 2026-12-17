// A-47 / A-48 Staff rules (PRD §4.3 Staff Manage ▸, §6.2 staff, BR-P4-BR-P7,
// BR-G5, OQ-23). Pure: the form, the server actions, the queries and the
// unit tests share them.
import type { FieldErrors } from "@/lib/action-result";
import {
  SAVE_MAX_BYTES,
  SAVE_MAX_NEW_DOCUMENTS,
  totalBytes,
} from "@/lib/file-type";
import { parseRecordId } from "@/lib/record";
import { STAFF_ROLE } from "../teachers";

// BR-P7 (OQ-23): every staff member is a teacher. The form's Roles select
// offers this one value; the server writes user.role = STAFF_ROLE whatever
// the request says.
export { STAFF_ROLE };
export const STAFF_ROLES = ["TEACHER"] as const;
export type StaffRoleValue = (typeof STAFF_ROLES)[number];
export const STAFF_ROLE_LABEL: Record<StaffRoleValue, string> = {
  TEACHER: "Teacher",
};

/**
 * Every text field of the staff form: its label (as Staff Add 2.png writes
 * it) and its column size.
 */
export const STAFF_TEXT_FIELDS = {
  staffCode: { label: "Staff Id", max: 20 },
  firstName: { label: "First Name", max: 50 },
  lastName: { label: "Last Name", max: 50 },
  fatherName: { label: "Father Name", max: 100 },
  motherName: { label: "Mother Name", max: 100 },
  email: { label: "Email", max: 255 },
  phone: { label: "Phone", max: 20 },
  emergencyContact: { label: "Emergency Contact", max: 20 },
  currentAddress: { label: "Current Address", max: 255 },
  permanentAddress: { label: "Permanent Address", max: 255 },
} as const;

export type StaffTextField = keyof typeof STAFF_TEXT_FIELDS;

export function required(label: string): string {
  return `${label} is required`;
}

export function tooLong(field: StaffTextField): string {
  const { label, max } = STAFF_TEXT_FIELDS[field];
  return `${label} must be ${max} characters or less`;
}

/** Letters, digits and hyphens: "T-104", "ZZS-001". */
export const STAFF_CODE_PATTERN = /^[A-Za-z0-9-]+$/;

export const MARITAL_STATUSES = ["MARRIED", "UNMARRIED"] as const;
export type MaritalStatusValue = (typeof MARITAL_STATUSES)[number];
export const MARITAL_STATUS_LABEL: Record<MaritalStatusValue, string> = {
  MARRIED: "Married",
  UNMARRIED: "Unmarried",
};

/** Basic Salary: DECIMAL(12,2), so at most 10 digits before the point. */
export const SALARY_MAX = "9999999999.99";
const SALARY_INTEGER_DIGITS = 10;

export const STAFF_MESSAGES = {
  staffCodeInvalid: "Staff Id may only have letters, digits and hyphens",
  staffCodeTaken: "A staff member with this Staff Id already exists",
  choiceInvalid: "Choose an option from the list",
  designationGone: "The selected designation is no longer available",
  departmentGone: "The selected department is no longer available",
  dateInvalid: "Enter a valid date",
  dateOfBirthNotPast: "Date Of Birth must be in the past",
  dateOfBirthTooEarly: "Date Of Birth must be after 01 Jan 1900",
  joiningBeforeBirth: "Joining Date must be after the Date Of Birth",
  emailInvalid: "Enter a valid email address",
  emailTaken: "This email is already used by another account",
  phoneInvalid: "Enter a valid phone number",
  phoneTaken: "Another staff member already uses this phone number",
  salaryNegative: "Basic Salary must be 0 or more",
  salaryInvalid: "Basic Salary must be a number",
  salaryDecimals: "Basic Salary can have at most 2 decimals",
  salaryTooLarge: `Basic Salary must be ${SALARY_MAX} or less`,
  documentNameRequired: "Name is required",
  documentNameTooLong: "Name must be 100 characters or less",
  documentFileRequired: "Choose a file",
  tooManyDocuments: `You can add at most ${SAVE_MAX_NEW_DOCUMENTS} documents in one save. Save, then add more documents by editing the staff member.`,
  filesTooLarge:
    "Files in one save can total 20 MB at most. Save, then add more documents by editing the staff member.",
  noDesignations:
    "No active designations yet. Add one in Staff ▸ Designations.",
  noDepartments: "No active departments yet. Add one in Staff ▸ Departments.",
  passwordNotChanged: "The password is not changed here.",
  deleteAlso: "This also deletes their login account and documents.",
  linkedRecords:
    "This staff member has linked records and can't be deleted. Set them Inactive instead.",
  notFound: "This staff member no longer exists",
  saveFailed: "We couldn't save the staff member. Please try again.",
  deleteFailed: "We couldn't delete the staff member. Please try again.",
  notAvailable: "Not available",
} as const;

/** What stops a staff member's delete (BR-G3), as the message says it. */
export const DELETE_BLOCKERS = {
  subjectAssign: "are assigned in Subject Assign",
  classRoutine: "are in the class routine",
  manager: "manage a department",
  files: "uploaded files",
} as const;

export type DeleteBlocker = keyof typeof DELETE_BLOCKERS;

/** "Samuel Turner can't be deleted because they manage a department. …" */
export function cantDelete(name: string, blocker: DeleteBlocker): string {
  return `${name} can't be deleted because they ${DELETE_BLOCKERS[blocker]}. Set them Inactive instead.`;
}

/**
 * Basic Salary's problem, or null: a number of 0 or more with at most two
 * decimals, up to 9999999999.99. Checked as text, so no float ever holds
 * the amount; Prisma stores the text as a Decimal.
 */
export function salaryProblem(value: string): string | null {
  const M = STAFF_MESSAGES;
  if (value === "") return required("Basic Salary");
  if (/^-\s*\d*\.?\d+$/.test(value)) return M.salaryNegative;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return M.salaryInvalid;
  const [, whole = "", decimals = ""] = match;
  if (decimals.length > 2) return M.salaryDecimals;
  if (whole.replace(/^0+(?=\d)/, "").length > SALARY_INTEGER_DIGITS) {
    return M.salaryTooLarge;
  }
  return null;
}

/** "Samuel Turner"; a staff member may have no last name. */
export function fullName(staff: {
  firstName: string;
  lastName: string | null;
}): string {
  return staff.lastName
    ? `${staff.firstName} ${staff.lastName}`
    : staff.firstName;
}

/**
 * A seeded teacher's name split for the form's first edit: the first word,
 * then the rest. The admin can correct both before saving.
 */
export function splitName(name: string): {
  firstName: string;
  lastName: string;
} {
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

export const DOCUMENT_NAME_MAX = 100;

/** The field a document row's message goes under, as the form names it. */
export function documentField(
  index: number,
  field: "name" | "file",
): `documents.${number}.${"name" | "file"}` {
  return `documents.${index}.${field}`;
}

/**
 * BR-G5 per save: at most 5 new documents, and the photo and documents at
 * most 20 MB together. null when the save may go ahead.
 */
export function saveFilesProblem(
  newDocuments: number,
  files: readonly (Blob | null | undefined)[],
): string | null {
  if (newDocuments > SAVE_MAX_NEW_DOCUMENTS) {
    return STAFF_MESSAGES.tooManyDocuments;
  }
  if (totalBytes(files) > SAVE_MAX_BYTES) return STAFF_MESSAGES.filesTooLarge;
  return null;
}

/** What the form may offer, as the server loads it for this save. */
export type StaffChoices = {
  designationIds: ReadonlySet<number>;
  departmentIds: ReadonlySet<number>;
};

/**
 * Which chosen designation or department can't be used (inactive or
 * deleted, BR-G2). The server builds the choices with activeOrKept, so an
 * edit may keep what it has. Empty when both are fine.
 */
export function choiceProblems(
  values: { designationId: number; departmentId: number },
  choices: StaffChoices,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!choices.designationIds.has(values.designationId)) {
    errors.designationId = STAFF_MESSAGES.designationGone;
  }
  if (!choices.departmentIds.has(values.departmentId)) {
    errors.departmentId = STAFF_MESSAGES.departmentGone;
  }
  return errors;
}

/**
 * A teacher's user id from the URL or the client: Better Auth's ids are
 * letters and digits (the seed's too), at most VARCHAR(191). Anything else
 * is null, and the page shows 404.
 */
export function parseUserId(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,191}$/.test(value)
    ? value
    : null;
}

/** The list's filters in the URL: ?role=, ?department=, ?designation=, ?q=. */
export const FILTER_PARAM = {
  role: "role",
  department: "department",
  designation: "designation",
} as const;

/** The Select Role filter's one value. */
export const ROLE_FILTER_VALUE = STAFF_ROLE;

export const SEARCH_MAX_LENGTH = 100;
/** More words than this are not searched. */
const SEARCH_MAX_WORDS = 5;

export type StaffListFilter = {
  /** Only "teacher": every row is a teacher. */
  role: typeof STAFF_ROLE | null;
  departmentId: number | null;
  designationId: number | null;
  /** The search's words; each must match the staff member somewhere. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** The Staff list's filters, from its URL; anything odd is ignored. */
export function parseStaffFilter(params: {
  [key: string]: string | string[] | undefined;
}): StaffListFilter {
  const role =
    first(params[FILTER_PARAM.role]) === ROLE_FILTER_VALUE ? STAFF_ROLE : null;
  const words = first(params.q)
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, SEARCH_MAX_WORDS);
  return {
    role,
    departmentId: parseRecordId(first(params[FILTER_PARAM.department])),
    designationId: parseRecordId(first(params[FILTER_PARAM.designation])),
    words,
  };
}

/**
 * A search word's digits when it is written like a phone number
 * ("555-0113", "(617)"), so it also finds "+1 (617) 555-0113"; else null.
 */
export function phoneWordDigits(word: string): string | null {
  if (!/^[0-9 +\-()]+$/.test(word)) return null;
  const digits = word.replace(/\D/g, "");
  return digits === "" ? null : digits;
}
