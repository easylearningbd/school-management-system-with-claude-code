// Admin reports (PRD §4.3 Reports ▸ Report; A-60 Due Fees, A-61 Fees
// Collection): what both report sheets share. Their Class and Section are
// always those of the fee's fees assign (the class the fee was assigned
// in), never the student's enrollment now, so an old report reads the same
// after a promotion.

import { parseRecordId } from "@/lib/record";

/** A URL parameter's first value, trimmed; "" when it is missing. */
export function firstParam(value: string | string[] | undefined): string {
  return ((Array.isArray(value) ? value[0] : value) ?? "").trim().slice(0, 20);
}

/** A class-section the Filtering card offers (ClassSectionSelect's choices). */
export type ClassChoice = {
  id: number;
  label: string;
  sections: readonly { id: number; label: string }[];
};

/** The class and section filters as applied: a section only within its class. */
export type ClassFilter = {
  classId: number | null;
  sectionId: number | null;
  /** The meta line's "One (B)", "One" or "All". */
  text: string;
};

/**
 * The URL's class and section, kept only when the card offers them: an
 * unknown class drops both, a section the class doesn't have drops the
 * section. Old links and made-up ids fall back to "All".
 */
export function classFilterOf(
  classParam: string,
  sectionParam: string,
  classes: readonly ClassChoice[],
): ClassFilter {
  const classId = parseRecordId(classParam);
  const schoolClass = classes.find((choice) => choice.id === classId);
  if (!schoolClass) return { classId: null, sectionId: null, text: ALL };
  const sectionId = parseRecordId(sectionParam);
  const section = schoolClass.sections.find((s) => s.id === sectionId);
  return {
    classId: schoolClass.id,
    sectionId: section ? section.id : null,
    text: classFilterText(schoolClass.label, section ? section.label : null),
  };
}

/** The meta line's value for a filter left empty. */
export const ALL = "All";

/**
 * The meta line's Class: "All" without a class, "One" for a class (every
 * section), "One (B)" for a class and section.
 */
export function classFilterText(
  className: string | null,
  sectionName: string | null,
): string {
  if (className === null) return ALL;
  return sectionName === null ? className : `${className} (${sectionName})`;
}

/**
 * Names in the reports' order: case and accents ignored, as the database's
 * collation sorts the Class dropdown's sections.
 */
export const NAME_ORDER = new Intl.Collator("en", { sensitivity: "base" });
