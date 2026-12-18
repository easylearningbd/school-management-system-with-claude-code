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

/**
 * BR-A1: the sections an edit unticks that Subject Assign (or the class or
 * exam routine, or an exam assign) still uses for the class, by name:
 * "Section A is used…", "Sections A and B are used…".
 */
export function sectionsInUseMessage(
  names: readonly string[],
  usedIn:
    | "Subject Assign"
    | "the class routine"
    | "the exam routine"
    | "exam assigns"
    | "homework" = "Subject Assign",
): string {
  const tail = `used in ${usedIn} for this class and can't be removed.`;
  if (names.length === 1) return `Section ${names[0]} is ${tail}`;
  const list = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Sections ${list} are ${tail}`;
}

/**
 * BR-A1, BR-G3: the sections of the class that still have students enrolled
 * (in any session), by name: "Section B has students in this class…".
 */
export function sectionsWithStudentsMessage(names: readonly string[]): string {
  const tail = "in this class and can't be removed.";
  if (names.length === 1) return `Section ${names[0]} has students ${tail}`;
  const list = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Sections ${list} have students ${tail}`;
}

/** A choice's label: an inactive one still linked says so. */
export function choiceLabel(name: string, status: RecordStatusValue): string {
  return status === "ACTIVE" ? name : `${name} (Inactive)`;
}
