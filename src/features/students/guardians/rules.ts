// Guardian rules (PRD §4.3 Guardian, §6.2 guardian, OQ-7). Pure: the form,
// the server actions and the unit tests share them.

/**
 * Every text field of the guardian form: its label (as Guardian Create.png
 * writes it, used in "… must be N characters or less") and its column size.
 */
export const GUARDIAN_TEXT_FIELDS = {
  fatherName: { label: "Father Name", max: 100 },
  fatherPhone: { label: "Father Mobile", max: 20 },
  fatherProfession: { label: "Father Profession", max: 100 },
  motherName: { label: "Mother Name", max: 100 },
  motherPhone: { label: "Mother Mobile", max: 20 },
  motherProfession: { label: "Mother Profession", max: 100 },
  fatherNationality: { label: "Father Nationality", max: 100 },
  fatherIdNumber: { label: "Father ID", max: 50 },
  motherIdNumber: { label: "Mother ID", max: 50 },
  name: { label: "Guardian Name", max: 100 },
  phone: { label: "Guardian Mobile", max: 20 },
  profession: { label: "Guardian Profession", max: 100 },
  email: { label: "Guardian Email", max: 255 },
  address: { label: "Guardian Address", max: 255 },
  relation: { label: "Guardian Relation", max: 50 },
  position: { label: "Position", max: 100 },
  placeOfWork: { label: "Place Of Work", max: 150 },
} as const;

export type GuardianTextField = keyof typeof GUARDIAN_TEXT_FIELDS;

/** The three photos: the guardian's, the father's and the mother's. */
export const GUARDIAN_IMAGE_FIELDS = [
  "image",
  "fatherImage",
  "motherImage",
] as const;

export type GuardianImageField = (typeof GUARDIAN_IMAGE_FIELDS)[number];

export const GUARDIAN_IMAGE_LABEL: Record<GuardianImageField, string> = {
  image: "Guardian Image",
  fatherImage: "Father Image",
  motherImage: "Mother Image",
};

export function tooLong(field: GuardianTextField): string {
  const { label, max } = GUARDIAN_TEXT_FIELDS[field];
  return `${label} must be ${max} characters or less`;
}

// A mobile number: 7 to 20 characters of digits, spaces, "+", "-" and round
// brackets, with at least 7 digits. Stored as typed; compared by its digits.
const PHONE_PATTERN = /^[0-9 +\-()]{7,20}$/;
const PHONE_MIN_DIGITS = 7;

/** The digits of a phone number: "+1 (202) 555-0134" → "12025550134". */
export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isValidPhone(phone: string): boolean {
  return (
    PHONE_PATTERN.test(phone) && phoneDigits(phone).length >= PHONE_MIN_DIGITS
  );
}

/**
 * What the list's search box looks for (?q=): its words in the name or the
 * email, ignoring case; and, when it is written like a phone number, its
 * digits in the phone's digits. null for no search.
 */
export type GuardianSearch = { text: string; digits: string | null };

export const SEARCH_MAX_LENGTH = 100;

export function parseGuardianSearch(
  value: string | string[] | undefined,
): GuardianSearch | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = (raw ?? "").trim().slice(0, SEARCH_MAX_LENGTH);
  if (text === "") return null;
  // "555-0134" searches phones; "guardian34" does not, though it holds digits.
  const digits = /^[0-9 +\-()]+$/.test(text) ? phoneDigits(text) : "";
  return { text, digits: digits === "" ? null : digits };
}
