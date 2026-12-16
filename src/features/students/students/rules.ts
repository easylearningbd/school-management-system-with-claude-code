// Student rules (PRD §4.3 Students, §6.2 student, BR-P1…BR-P6, BR-G5). Pure:
// the form, the server actions and the unit tests share them.
import type { FieldErrors } from "@/lib/action-result";
import { parseRecordId, type RecordStatusValue } from "@/lib/record";
import {
  SAVE_MAX_BYTES,
  SAVE_MAX_NEW_DOCUMENTS,
  totalBytes,
} from "@/lib/file-type";

/**
 * Every text field of the student form: its label (as Student Create 2.png
 * writes it, with "Residence" and "Spoken" spelled right; PRD §10.3) and its
 * column size.
 */
export const STUDENT_TEXT_FIELDS = {
  admissionNo: { label: "Admission No", max: 20 },
  firstName: { label: "First Name", max: 50 },
  lastName: { label: "Last Name", max: 50 },
  arabicName: { label: "Arabic Name", max: 100 },
  previousSchoolInfo: { label: "Previous School Information", max: 1000 },
  mobile: { label: "Mobile", max: 20 },
  email: { label: "Email", max: 255 },
  residenceAddress: { label: "Residence Address", max: 255 },
  emergencyContact: { label: "Emergency Contact", max: 20 },
  placeOfBirth: { label: "Place Of Birth", max: 100 },
  nationality: { label: "Student Nationality", max: 100 },
  cprNumber: { label: "CPR Number", max: 50 },
  spokenLanguage: { label: "Student Spoken Language At Home", max: 100 },
  idCertificate: { label: "ID Certificate", max: 100 },
  healthStatus: { label: "Health Status", max: 255 },
  username: { label: "Username", max: 30 },
} as const;

export type StudentTextField = keyof typeof STUDENT_TEXT_FIELDS;

export function required(label: string): string {
  return `${label} is required`;
}

export function tooLong(field: StudentTextField): string {
  const { label, max } = STUDENT_TEXT_FIELDS[field];
  return `${label} must be ${max} characters or less`;
}

export const GENDERS = ["MALE", "FEMALE"] as const;
export type GenderValue = (typeof GENDERS)[number];
export const GENDER_LABEL: Record<GenderValue, string> = {
  MALE: "Male",
  FEMALE: "Female",
};

export const RELIGIONS = [
  "Islam",
  "Hindu",
  "Christian",
  "Buddhist",
  "Other",
] as const;

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

/** Letters, digits and hyphens: "2023-114", "ZZT-001". */
export const ADMISSION_NO_PATTERN = /^[A-Za-z0-9-]+$/;

export const ROLL_NO_MIN = 1;
export const ROLL_NO_MAX = 9999;
export const RANK_MIN = 1;
export const RANK_MAX = 20;
export const SIBLINGS_MIN = 0;
export const SIBLINGS_MAX = 20;

/**
 * The password a student gets when the admin picks "Default Password
 * (123456)". Shorter than the password policy on purpose: the student must
 * choose a new one at the first sign-in (must_change_password, PRD §3.5).
 */
export const DEFAULT_PASSWORD = "123456";

export const PASSWORD_MODES = ["DEFAULT", "CUSTOM"] as const;
export type PasswordMode = (typeof PASSWORD_MODES)[number];

/**
 * The login email of a student without an email of their own. ".invalid" is
 * reserved (RFC 2606): no mail can ever reach it, and no real address is it.
 */
export const NO_EMAIL_DOMAIN = "students.invalid";

export function placeholderEmail(username: string): string {
  return `${username}@${NO_EMAIL_DOMAIN}`;
}

/** The user's login email: the student's own email, or the placeholder. */
export function loginEmailOf(email: string | null, username: string): string {
  return email ?? placeholderEmail(username);
}

/**
 * The username a student gets: the one typed, else the Admission No; stored
 * in lower case (the username plugin compares in lower case too).
 */
export function usernameFor(
  typed: string | null,
  admissionNo: string,
): { username: string; displayUsername: string } {
  const display = typed ?? admissionNo;
  return { username: display.toLowerCase(), displayUsername: display };
}

export const STUDENT_MESSAGES = {
  admissionNoInvalid: "Admission No may only have letters, digits and hyphens",
  admissionNoTaken: "A student with this Admission No already exists",
  rollNoInvalid: `Roll No must be a whole number from ${ROLL_NO_MIN} to ${ROLL_NO_MAX}`,
  dateInvalid: "Enter a valid date",
  dateOfBirthNotPast: "Date Of Birth must be in the past",
  dateOfBirthTooEarly: "Date Of Birth must be after 01 Jan 1900",
  admissionDateFuture: "Admission Date can't be in the future",
  admissionDateBeforeBirth: "Admission Date can't be before the Date Of Birth",
  choiceInvalid: "Choose an option from the list",
  guardianRequired: "Guardian is required",
  phoneInvalid: "Enter a valid mobile number",
  emailInvalid: "Enter a valid email address",
  emailTaken: "This email is already used by another account",
  rankInvalid: `Rank In Family must be a whole number from ${RANK_MIN} to ${RANK_MAX}`,
  siblingsInvalid: `Number Of Brothers/sisters must be a whole number from ${SIBLINGS_MIN} to ${SIBLINGS_MAX}`,
  usernameInvalid:
    "Username must be 3–30 characters: letters, digits, dots, hyphens or underscores",
  usernameFromAdmissionNo:
    "Admission No is too short to be the username. Enter a username of 3–30 characters.",
  usernameTaken: "This username is already taken",
  passwordsDoNotMatch: "Passwords do not match",
  documentNameRequired: "Name is required",
  documentNameTooLong: "Name must be 100 characters or less",
  documentFileRequired: "Choose a file",
  tooManyDocuments: `You can add at most ${SAVE_MAX_NEW_DOCUMENTS} documents in one save. Save, then add more documents by editing the student.`,
  filesTooLarge:
    "Files in one save can total 20 MB at most. Save, then add more documents by editing the student.",
  classGone: "The selected class is no longer available",
  sectionGone: "The selected section is no longer available",
  shiftGone: "The selected shift is no longer available",
  categoryGone: "The selected category is no longer available",
  departmentGone: "The selected department is no longer available",
  guardianGone: "The selected guardian is no longer available",
  noSession:
    "There is no academic session to enrol the student in. Add one first.",
  noDepartments: "No active departments yet. Add one in Staff ▸ Departments.",
  siblingsFailed: "We couldn't load the siblings. Please try again.",
  deleteAlso: "This also deletes the student's login account and documents.",
  hasRecords:
    "This student has records and can't be deleted. Set the student Inactive instead.",
} as const;

/** "Roll No 14 is already used in Three (B)". */
export function rollNoTaken(
  rollNo: number,
  className: string,
  sectionName: string,
): string {
  return `Roll No ${rollNo} is already used in ${className} (${sectionName})`;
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
 * BR-G5 per save: at most 5 new documents, and every file sent (photo,
 * previous-school document, documents) at most 20 MB together. The message
 * goes under "documents"; null when the save may go ahead.
 */
export function saveFilesProblem(
  newDocuments: number,
  files: readonly (Blob | null | undefined)[],
): string | null {
  if (newDocuments > SAVE_MAX_NEW_DOCUMENTS) {
    return STUDENT_MESSAGES.tooManyDocuments;
  }
  if (totalBytes(files) > SAVE_MAX_BYTES) return STUDENT_MESSAGES.filesTooLarge;
  return null;
}

/**
 * The rows a select offers (BR-G2): the active ones, and on edit the
 * student's own saved one (keptId) even when it has become inactive, so an
 * edit may keep what it has. A Prisma where; the rows' labels then say
 * "(Inactive)" (choiceLabel).
 */
export function activeOrKept(
  keptId: number | null | undefined,
):
  | { status: RecordStatusValue }
  | { OR: [{ status: RecordStatusValue }, { id: number }] } {
  return keptId == null
    ? { status: "ACTIVE" }
    : { OR: [{ status: "ACTIVE" }, { id: keptId }] };
}

/** What the form may offer, as the server loads it for this save. */
export type StudentChoices = {
  /** Each offered class with the sections it offers. */
  classes: readonly { id: number; sections: readonly { id: number }[] }[];
  shiftIds: ReadonlySet<number>;
  categoryIds: ReadonlySet<number>;
  departmentIds: ReadonlySet<number>;
  guardianIds: ReadonlySet<number>;
};

export type StudentChoiceValues = {
  departmentId: number;
  classId: number;
  sectionId: number;
  shiftId: number | null;
  studentCategoryId: number | null;
  guardianId: number;
};

/**
 * Which chosen department, class, section, shift, category or guardian
 * can't be used (inactive, deleted, or the section not linked in Class
 * Setup: BR-A1, BR-G2). The server builds the choices with activeOrKept, so
 * an edit may keep what it has. Empty when all are fine.
 */
export function choiceProblems(
  values: StudentChoiceValues,
  choices: StudentChoices,
): FieldErrors {
  const M = STUDENT_MESSAGES;
  const errors: FieldErrors = {};
  if (!choices.departmentIds.has(values.departmentId)) {
    errors.departmentId = M.departmentGone;
  }
  const schoolClass = choices.classes.find((c) => c.id === values.classId);
  if (!schoolClass) errors.classId = M.classGone;
  else if (!schoolClass.sections.some((s) => s.id === values.sectionId)) {
    errors.sectionId = M.sectionGone;
  }
  if (values.shiftId !== null && !choices.shiftIds.has(values.shiftId)) {
    errors.shiftId = M.shiftGone;
  }
  if (
    values.studentCategoryId !== null &&
    !choices.categoryIds.has(values.studentCategoryId)
  ) {
    errors.studentCategoryId = M.categoryGone;
  }
  if (!choices.guardianIds.has(values.guardianId)) {
    errors.guardianId = M.guardianGone;
  }
  return errors;
}

/** "Erica Foster". */
export function fullName(student: {
  firstName: string;
  lastName: string;
}): string {
  return `${student.firstName} ${student.lastName}`;
}

/** The list's filters in the URL: ?class=, ?section=, ?department= and ?q=. */
export const FILTER_PARAM = {
  class: "class",
  section: "section",
  department: "department",
} as const;

export const SEARCH_MAX_LENGTH = 100;
/** More words than this are not searched. */
const SEARCH_MAX_WORDS = 5;
/** A word of digits only this long may be a roll number. */
const ROLL_NO_DIGITS = /^\d{1,4}$/;

export type StudentListFilter = {
  classId: number | null;
  /** Only with a class: a section is chosen within the class. */
  sectionId: number | null;
  departmentId: number | null;
  /** The keyword's words; each must match the student somewhere. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** The Student List's filters, from its URL; anything odd is ignored. */
export function parseStudentFilter(params: {
  [key: string]: string | string[] | undefined;
}): StudentListFilter {
  const classId = parseRecordId(first(params[FILTER_PARAM.class]));
  const sectionId =
    classId === null
      ? null
      : parseRecordId(first(params[FILTER_PARAM.section]));
  const departmentId = parseRecordId(first(params[FILTER_PARAM.department]));
  const words = first(params.q)
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, SEARCH_MAX_WORDS);
  return { classId, sectionId, departmentId, words };
}

/** Whether a keyword word can be a roll number (1–9999). */
export function rollNoOf(word: string): number | null {
  if (!ROLL_NO_DIGITS.test(word)) return null;
  const rollNo = Number(word);
  return rollNo >= ROLL_NO_MIN && rollNo <= ROLL_NO_MAX ? rollNo : null;
}

/** The details page's tabs (A-55, T-18), in the design's order. */
export const DETAILS_TABS = [
  { key: "profile", label: "Profile" },
  { key: "guardian", label: "Guardian" },
  { key: "fees", label: "Fees" },
  { key: "result", label: "Result" },
  { key: "exam", label: "Exam" },
  { key: "attendance", label: "Attendance" },
  { key: "leave", label: "Leave" },
] as const;

export type DetailsTab = (typeof DETAILS_TABS)[number]["key"];

export const DETAILS_TAB_PARAM = "tab";

/** The tab in ?tab=; Profile when it is missing or unknown. */
export function parseDetailsTab(params: {
  [key: string]: string | string[] | undefined;
}): DetailsTab {
  const value = first(params[DETAILS_TAB_PARAM]);
  return DETAILS_TABS.find((tab) => tab.key === value)?.key ?? "profile";
}

/** The Class Section card: "Three - (B)", or "Not enrolled" this session. */
export function classSectionLabel(
  enrollment: { className: string; sectionName: string } | null,
): string {
  return enrollment === null
    ? "Not enrolled"
    : `${enrollment.className} - (${enrollment.sectionName})`;
}
