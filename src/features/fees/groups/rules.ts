// A-43 Fees Group rules (PRD §4.3 Finance ▸ Fees, BR-G1, BR-G3, BR-F6).
// Pure: the form, the server actions and the unit tests share them.

export const FEES_GROUP_MESSAGES = {
  // Fees Master (a later part) adds the check that gives it.
  inUse: "This fees group is used by fees masters and can't be deleted.",
} as const;

/**
 * The Name cell's tag for a group flagged Online Admission Fees: it is for
 * Admission Fees only, never assigned to enrolled students (BR-F6).
 */
export const ADMISSION_TAG = "Admission";
