// A-44 Fees Type rules (PRD §4.3 Finance ▸ Fees, BR-G1, BR-G3). Pure: the
// form, the server actions and the unit tests share them.

/** fees_type.code is VARCHAR(20). */
export const FEES_TYPE_CODE_MAX = 20;

/** Letters, numbers and "-" only: "TUI-JAN", "EXM-1". */
const CODE_PATTERN = /^[A-Za-z0-9-]+$/;

export const FEES_TYPE_MESSAGES = {
  codeChars: "Code can only use letters, numbers and hyphens",
  codeTooLong: `Code must be ${FEES_TYPE_CODE_MAX} characters or less`,
  duplicateCode: "A fees type with this code already exists",
  // Fees Master (a later part) adds the check that gives it.
  inUse: "This fees type is used by fees masters and can't be deleted.",
} as const;

export type CodeCheck =
  { ok: true; code: string | null } | { ok: false; message: string };

/**
 * The optional Code: trimmed and saved in upper case, so "zz-1" and "ZZ-1"
 * are one code. Blank is no code (NULL), which any number of types can have.
 */
export function checkFeesTypeCode(value: string): CodeCheck {
  const code = value.trim();
  if (code === "") return { ok: true, code: null };
  if (code.length > FEES_TYPE_CODE_MAX) {
    return { ok: false, message: FEES_TYPE_MESSAGES.codeTooLong };
  }
  if (!CODE_PATTERN.test(code)) {
    return { ok: false, message: FEES_TYPE_MESSAGES.codeChars };
  }
  return { ok: true, code: code.toUpperCase() };
}
