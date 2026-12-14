// BR-A2 Subject: the code is unique and is kept in upper case; Category is
// Mandatory or Optional; Type is Theory or Practical. Pure, so the form, the
// server action and the tests share them.

export const SUBJECT_CATEGORIES = ["MANDATORY", "OPTIONAL"] as const;
export type SubjectCategoryValue = (typeof SUBJECT_CATEGORIES)[number];

export const SUBJECT_TYPES = ["THEORY", "PRACTICAL"] as const;
export type SubjectTypeValue = (typeof SUBJECT_TYPES)[number];

export const CATEGORY_LABEL: Record<SubjectCategoryValue, string> = {
  MANDATORY: "Mandatory",
  OPTIONAL: "Optional",
};

export const TYPE_LABEL: Record<SubjectTypeValue, string> = {
  THEORY: "Theory",
  PRACTICAL: "Practical",
};

/** The code column's size (VARCHAR(20)). */
export const CODE_MAX_LENGTH = 20;

/** Letters, numbers and hyphens, once normalized (so upper case only). */
export const CODE_PATTERN = /^[A-Z0-9-]+$/;

/** How a code is saved: no surrounding spaces, upper case ("math-101 " → "MATH-101"). */
export function normalizeSubjectCode(code: string): string {
  return code.trim().toUpperCase();
}
