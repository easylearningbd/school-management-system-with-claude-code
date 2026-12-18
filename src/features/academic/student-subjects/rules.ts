// S-02 My Subjects (PRD §4.5): the student's subjects and their teachers,
// from the Subject Assign of their own class-section (A-09). Pure parts:
// the order, the numbering, the Type badge and the messages.
import type { BadgeTone } from "@/components/ui/badge";
import { TYPE_LABEL, type SubjectTypeValue } from "../subjects/rules";

export const STUDENT_SUBJECTS_MESSAGES = {
  noSubjects: "No subjects have been assigned to your class yet",
} as const;

/** One row of the table (Subject 2.png): SL, Name, Code, Type, Teacher. */
export type StudentSubjectRow = {
  sl: number;
  name: string;
  code: string;
  /** "Theory" / "Practical" */
  typeLabel: string;
  teacherName: string;
  teacherEmail: string;
};

/** A Subject Assign row as read: the subject and its teacher. */
export type AssignedSubject = {
  subject: { name: string; code: string; type: SubjectTypeValue };
  teacher: { name: string; email: string };
};

// Numeric-aware, so "102" comes before "1000" and "ZZ9" before "ZZ10"; the
// case is ignored.
const CODE_ORDER = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

/** By code, numbers inside the code compared as numbers. */
export function compareSubjectCodes(a: string, b: string): number {
  return CODE_ORDER.compare(a, b);
}

/** The table's rows: by code (then name), numbered from 1. */
export function studentSubjectRows(
  assigned: readonly AssignedSubject[],
): StudentSubjectRow[] {
  return [...assigned]
    .sort(
      (a, b) =>
        compareSubjectCodes(a.subject.code, b.subject.code) ||
        CODE_ORDER.compare(a.subject.name, b.subject.name),
    )
    .map((item, index) => ({
      sl: index + 1,
      name: item.subject.name,
      code: item.subject.code,
      typeLabel: TYPE_LABEL[item.subject.type],
      teacherName: item.teacher.name,
      teacherEmail: item.teacher.email,
    }));
}

/** The Type badge's dot: green for Practical, grey for Theory (the design). */
export function typeTone(typeLabel: string): BadgeTone {
  return typeLabel === TYPE_LABEL.PRACTICAL ? "success" : "neutral";
}
