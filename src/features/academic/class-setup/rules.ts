// Class Setup business rules (BR-A1, BR-G2). Pure: the server action reads
// the facts from the database and these decide, so tests need no database.
import type { FieldErrors } from "@/lib/action-result";
import type { RecordStatusValue } from "@/lib/record";
import { CLASS_SETUP_MESSAGES, type ClassSetupValues } from "./schemas";

const M = CLASS_SETUP_MESSAGES;

/** What the database says about the class and sections a form chose. */
export type ClassSetupFacts = {
  /** The chosen class's status, or null when there is no such class. */
  classStatus: RecordStatusValue | null;
  /** The setup that already has the chosen class, if any. */
  setupIdOfClass: number | null;
  /** The chosen sections that exist, with their status. */
  sections: readonly { id: number; status: RecordStatusValue }[];
};

/** The setup being edited, as saved: its own class and sections stay allowed. */
export type ClassSetupEditing = {
  setupId: number;
  classId: number;
  sectionIds: readonly number[];
};

/**
 * Why the chosen class or sections can't be saved, per field; null when they
 * can. A class or section must exist and be active (BR-G2), except one the
 * setup already has: an edit may keep it after it was made inactive. A class
 * has one setup at most (BR-A1).
 */
export function classSetupErrors(
  values: ClassSetupValues,
  facts: ClassSetupFacts,
  editing?: ClassSetupEditing,
): FieldErrors | null {
  const errors: FieldErrors = {};

  const keepsClass = editing?.classId === values.classId;
  if (
    facts.classStatus === null ||
    (facts.classStatus !== "ACTIVE" && !keepsClass)
  ) {
    errors.classId = M.classGone;
  } else if (
    facts.setupIdOfClass !== null &&
    facts.setupIdOfClass !== editing?.setupId
  ) {
    errors.classId = M.alreadySetUp;
  }

  const found = new Map(facts.sections.map((s) => [s.id, s.status]));
  const usable = (id: number) =>
    found.get(id) === "ACTIVE" ||
    (found.has(id) && (editing?.sectionIds.includes(id) ?? false));
  if (!values.sectionIds.every(usable)) errors.sectionIds = M.sectionsGone;

  return Object.keys(errors).length > 0 ? errors : null;
}

/** A choice's label: an inactive one still linked says so. */
export function choiceLabel(name: string, status: RecordStatusValue): string {
  return status === "ACTIVE" ? name : `${name} (Inactive)`;
}
