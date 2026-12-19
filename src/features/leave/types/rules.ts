// A-40 Leave Type rules (PRD §4.3 Leave, BR-G1, BR-G3, OQ-22). Pure: the
// form, the server actions and the unit tests share them. The name follows
// BR-G1 like every name + status table (lib/name-status.ts).

/** leave_type.description is VARCHAR(500). */
export const LEAVE_TYPE_DESCRIPTION_MAX = 500;

/** How much of a description the table shows (Leave Type 2.png). */
export const SHORT_DESC_LENGTH = 60;

export const LEAVE_TYPE_MESSAGES = {
  descriptionTooLong: `Description must be ${LEAVE_TYPE_DESCRIPTION_MAX} characters or less`,
  inUse: "This leave type is used by leave requests and can't be deleted.",
} as const;

/**
 * The Short Desc column: the description cut to 60 characters with "…"
 * (the full text shows on hover), or "N/A" when there is none, as the
 * Department table writes a missing manager.
 */
export function shortDescription(description: string | null): string {
  if (description === null) return "N/A";
  if (description.length <= SHORT_DESC_LENGTH) return description;
  return `${description.slice(0, SHORT_DESC_LENGTH - 1).trimEnd()}…`;
}

/** Who a leave type is for. Only Student types are made for now (OQ-22). */
export const LEAVE_ROLE_LABEL = {
  STUDENT: "Student",
  TEACHER: "Teacher",
} as const;
