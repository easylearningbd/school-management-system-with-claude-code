// Online admission rules (PRD §4.2 P-03, A-35, BR-O1-BR-O3, OQ-8). Pure:
// the form, the server actions and the unit tests share them.
import { parseRecordId } from "@/lib/record";

/**
 * Every text field of the form: its label (as onlineadmission.png writes
 * it, with "Spoken" and "Residence" spelled right; PRD §10.3) and its
 * column size.
 */
export const ADMISSION_TEXT_FIELDS = {
  firstName: { label: "First Name", max: 50 },
  lastName: { label: "Last Name", max: 50 },
  email: { label: "Email Address", max: 255 },
  placeOfBirth: { label: "Place Of Birth", max: 100 },
  nationality: { label: "Student Nationality", max: 100 },
  spokenLanguage: { label: "Student Spoken Language At Home", max: 100 },
  residenceAddress: { label: "Residence Address", max: 255 },
  previousSchoolName: { label: "Previous School Name", max: 150 },
  documentName: { label: "Document Name", max: 100 },
  guardianName: { label: "Guardian Name", max: 100 },
  guardianPhone: { label: "Guardian Phone", max: 20 },
  guardianProfession: { label: "Guardian Profession", max: 100 },
  fatherName: { label: "Father Name", max: 100 },
  fatherPhone: { label: "Father Phone", max: 20 },
  fatherNationality: { label: "Father Nationality", max: 100 },
  fatherProfession: { label: "Father Profession", max: 100 },
  motherName: { label: "Mother Name", max: 100 },
  motherPhone: { label: "Mother Phone", max: 20 },
  motherProfession: { label: "Mother Profession", max: 100 },
} as const;

export type AdmissionTextField = keyof typeof ADMISSION_TEXT_FIELDS;

export function required(label: string): string {
  return `${label} is required`;
}

export function tooLong(field: AdmissionTextField): string {
  const { label, max } = ADMISSION_TEXT_FIELDS[field];
  return `${label} must be ${max} characters or less`;
}

export const ADMISSION_MESSAGES = {
  intro: "Please Fill Out The Form For Admission Guidance And Information.",
  closed: "Admissions are closed right now.",
  emailInvalid: "Enter a valid email address",
  dateOfBirthRequired: "Date Of Birth is required",
  dateInvalid: "Enter a valid date",
  dateOfBirthNotPast: "Date Of Birth must be in the past",
  dateOfBirthTooEarly: "Date Of Birth must be after 01 Jan 1900",
  selectSession: "Select an academic year session",
  selectClass: "Select a class",
  selectSection: "Select a section",
  selectGender: "Select a gender",
  selectReligion: "Select a religion",
  choiceInvalid: "Choose an option from the list",
  documentNameRequired: "Enter the document name",
  documentFileRequired: "Choose the document file",
  phoneInvalid: "Enter a valid phone number",
  sessionUnavailable:
    "This session is not open for admission. Choose another one.",
  classUnavailable: "This class is not open for admission. Choose another one.",
  sectionUnavailable:
    "This section is not open for admission. Choose another one.",
  shiftUnavailable: "This shift is not available. Choose another one.",
  tooMany:
    "Too many applications from this connection. Please try again later.",
  checkFields: "Check the highlighted fields.",
  sendFailed: "We couldn't send your application. Please try again.",
  thanks:
    "Thank you! Your admission request has been submitted. We will contact you soon.",
  numberIs: (applicationNo: string) =>
    `Your application number is ${applicationNo}.`,
  // A-35
  statusUpdated: "Status updated successfully",
  statusFailed: "We couldn't update the status. Please try again.",
  approvingNote: "Approving doesn't create a student yet.",
  confirmDelete: (name: string, applicationNo: string) =>
    `Delete the application of ${name} (${applicationNo})?`,
  filesDeletedToo:
    "The application and any photos or document sent with it will be deleted.",
} as const;

/**
 * A hidden field people never see or fill (P-03 spam check): a form that
 * comes back with it filled is a bot's, answered "sent" but never saved.
 * The name is one browsers don't autofill.
 */
export const HONEYPOT_FIELD = "officeNote";

/** BR-O3: at most this many saved applications per connection per hour. */
export const ADMISSION_RATE_LIMIT = 5;
export const ADMISSION_RATE_WINDOW_MS = 60 * 60 * 1000;

/** Whether one more application from a connection is refused (BR-O3). */
export function isRateLimited(recentApplications: number): boolean {
  return recentApplications >= ADMISSION_RATE_LIMIT;
}

/**
 * The sender's address as the server sees it: the first X-Forwarded-For
 * value (the proxy in front adds it), else X-Real-IP, else "unknown". Only
 * its HMAC is ever stored (BR-O3).
 */
export function clientIp(header: (name: string) => string | null): string {
  const forwarded = header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const real = header("x-real-ip")?.trim();
  return real || "unknown";
}

/** BR-O2: "ADM-2026-0001", the year's numbers counted from 1. */
export function applicationNumber(year: number, n: number): string {
  return `ADM-${year}-${String(n).padStart(4, "0")}`;
}

/** The numbering year of a school date ("2026-12-20" → 2026). */
export function admissionYear(today: string): number {
  return Number(today.slice(0, 4));
}

type SessionLike = {
  name: string;
  isCurrent: boolean;
  status: "ACTIVE" | "INACTIVE";
};

/**
 * The sessions a visitor may apply for: the active ones that are the
 * current session or come after it (their names sort after its name),
 * oldest first. None when there is no active current session: admissions
 * are closed.
 */
export function offeredSessions<T extends SessionLike>(
  sessions: readonly T[],
): T[] {
  const current = sessions.find(
    (session) => session.isCurrent && session.status === "ACTIVE",
  );
  if (!current) return [];
  return sessions
    .filter(
      (session) =>
        session.status === "ACTIVE" &&
        (session === current || session.name > current.name),
    )
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** OQ-8: the admin sets one of these; approving creates nothing yet. */
export const ADMISSION_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export const ADMISSION_STATUS_LABEL: Record<AdmissionStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/**
 * Who decided an application and when: set on Approved or Rejected,
 * cleared when it goes back to Pending.
 */
export function reviewOf(
  status: AdmissionStatus,
  reviewerId: string,
  now: Date,
): { reviewedById: string | null; reviewedAt: Date | null } {
  return status === "PENDING"
    ? { reviewedById: null, reviewedAt: null }
    : { reviewedById: reviewerId, reviewedAt: now };
}

/** The form's file fields and the kind each is stored as. */
export const ADMISSION_FILE_KIND = {
  studentImage: "STUDENT_IMAGE",
  guardianImage: "GUARDIAN_IMAGE",
  fatherImage: "FATHER_IMAGE",
  motherImage: "MOTHER_IMAGE",
  document: "DOCUMENT",
} as const;

export type AdmissionFileField = keyof typeof ADMISSION_FILE_KIND;
export type AdmissionFileKind =
  (typeof ADMISSION_FILE_KIND)[AdmissionFileField];

export const ADMISSION_IMAGE_FIELDS = [
  "studentImage",
  "guardianImage",
  "fatherImage",
  "motherImage",
] as const satisfies readonly AdmissionFileField[];

export type AdmissionImageField = (typeof ADMISSION_IMAGE_FIELDS)[number];

export const ADMISSION_IMAGE_LABEL: Record<AdmissionImageField, string> = {
  studentImage: "Student Image (100 X 100 Px)",
  guardianImage: "Guardian Image (100 X 100 Px)",
  fatherImage: "Father Image (100 X 100 Px)",
  motherImage: "Mother Image (100 X 100 Px)",
};

/** Photos open in the page; the document is always downloaded. */
export function admissionFileIsDownload(kind: AdmissionFileKind): boolean {
  return kind === "DOCUMENT";
}

export function fullName(person: {
  firstName: string;
  lastName: string;
}): string {
  return `${person.firstName} ${person.lastName}`;
}

/** The list's filters in the URL: ?class=, ?status= and ?q=. */
export const ADMISSION_FILTER_PARAM = {
  class: "class",
  status: "status",
} as const;

export const SEARCH_MAX_LENGTH = 100;
/** More words than this are not searched. */
const SEARCH_MAX_WORDS = 5;

export type AdmissionListFilter = {
  classId: number | null;
  status: AdmissionStatus | null;
  /** The keyword's words; each must match the application somewhere. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** The list's filters, from its URL; anything odd is ignored. */
export function parseAdmissionFilter(params: {
  [key: string]: string | string[] | undefined;
}): AdmissionListFilter {
  const classId = parseRecordId(first(params[ADMISSION_FILTER_PARAM.class]));
  const statusText = first(params[ADMISSION_FILTER_PARAM.status]);
  const status =
    ADMISSION_STATUSES.find((value) => value === statusText) ?? null;
  const words = first(params.q)
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, SEARCH_MAX_WORDS);
  return { classId, status, words };
}
