// Subject Assign business rules (BR-A1, BR-A3, BR-G2). Pure: the server
// action reads the facts from the database and these decide, so tests need
// no database.
import {
  isOfferedTeacher,
  type TeacherAccount,
} from "@/features/staff/teachers";
import type { FieldErrors } from "@/lib/action-result";
import type { RecordStatusValue } from "@/lib/record";

export const SUBJECT_ASSIGN_MESSAGES = {
  classRequired: "Class is required",
  sectionRequired: "Section is required",
  rowsRequired: "Add at least one subject and teacher",
  subjectRequired: "Subject is required",
  teacherRequired: "Teacher is required",
  duplicateSubject: "This subject is already added",
  alreadyAssigned:
    "Subjects are already assigned to this class and section. Please edit the existing record.",
  classGone: "The selected class is no longer available",
  sectionGone: "The selected section is no longer available",
  subjectGone: "The selected subject is no longer available",
  teacherGone: "The selected teacher is no longer available",
  tooManyRows: "There are more rows than subjects",
  noClasses:
    "No classes available. Set up a class on the Class Setup page first.",
  noSubjects: "No active subjects. Add one on the Subject page first.",
  noTeachers: "No teachers available yet.",
} as const;

const M = SUBJECT_ASSIGN_MESSAGES;

/** One subject row as the form sends it, once parsed. */
export type SubjectTeacher = { subjectId: number; teacherId: string };

/** What the server checks: the parsed form. */
export type SubjectAssignChoice = {
  classId: number;
  sectionId: number;
  rows: readonly SubjectTeacher[];
};

/** What the database says about the choices of a form. */
export type SubjectAssignFacts = {
  /** The class's status, or null when there is no such class. */
  classStatus: RecordStatusValue | null;
  /** The status of the class's Class Setup, or null when it has none. */
  setupStatus: RecordStatusValue | null;
  /** The section's status, or null when there is no such section. */
  sectionStatus: RecordStatusValue | null;
  /** Whether the class's setup links the section (BR-A1). */
  sectionLinked: boolean;
  /** The assign this session already has for the class-section, if any. */
  assignIdOfPair: number | null;
  /** The chosen subjects that exist, with their status. */
  subjects: readonly { id: number; status: RecordStatusValue }[];
  /** The chosen teachers that exist as users, with their role and staff status. */
  teachers: readonly ({ id: string } & TeacherAccount)[];
};

/** The assign being edited, as saved: what it already uses may stay (BR-G2). */
export type SubjectAssignEditing = {
  assignId: number;
  classId: number;
  sectionId: number;
  subjectIds: readonly number[];
  /** Its teachers: one who became inactive staff may stay (BR-P6). */
  teacherIds: readonly string[];
};

/** The field a row's message goes under, as the form names it. */
export function rowField(
  index: number,
  field: keyof SubjectTeacher,
): `rows.${number}.${keyof SubjectTeacher}` {
  return `rows.${index}.${field}`;
}

/**
 * Why the choices can't be saved, per field; null when they can.
 * - A new class-section pair must be in an active Class Setup, with the
 *   class and the section active (BR-A1, BR-G2). An edit that keeps its
 *   pair may keep it even if it became inactive meanwhile.
 * - One assign per class-section per session (BR-A3).
 * - Each subject must exist and be active, unless the assign already has it.
 * - Each teacher must be a user with the Teacher role who isn't inactive
 *   staff (BR-P6), unless the assign already has them.
 */
export function subjectAssignErrors(
  values: SubjectAssignChoice,
  facts: SubjectAssignFacts,
  editing?: SubjectAssignEditing,
): FieldErrors | null {
  const errors: FieldErrors = {};

  const keepsClass = editing?.classId === values.classId;
  const keepsPair = keepsClass && editing?.sectionId === values.sectionId;

  if (
    facts.classStatus === null ||
    (!keepsClass &&
      (facts.classStatus !== "ACTIVE" || facts.setupStatus !== "ACTIVE"))
  ) {
    errors.classId = M.classGone;
  }

  // A new class with an inactive setup is the class's message; the section
  // gets one only when it is the part that changed.
  if (
    facts.sectionStatus === null ||
    (!keepsPair &&
      (facts.sectionStatus !== "ACTIVE" ||
        !facts.sectionLinked ||
        (keepsClass && facts.setupStatus !== "ACTIVE")))
  ) {
    errors.sectionId = M.sectionGone;
  } else if (
    !errors.classId &&
    facts.assignIdOfPair !== null &&
    facts.assignIdOfPair !== editing?.assignId
  ) {
    errors.sectionId = M.alreadyAssigned;
  }

  const subjects = new Map(facts.subjects.map((s) => [s.id, s.status]));
  const teachers = new Map(facts.teachers.map((t) => [t.id, t]));
  values.rows.forEach((row, index) => {
    const status = subjects.get(row.subjectId);
    const kept = editing?.subjectIds.includes(row.subjectId) ?? false;
    if (status === undefined || (status !== "ACTIVE" && !kept)) {
      errors[rowField(index, "subjectId")] = M.subjectGone;
    }
    const keptTeacher = editing?.teacherIds.includes(row.teacherId) ?? false;
    if (!isOfferedTeacher(teachers.get(row.teacherId), keptTeacher)) {
      errors[rowField(index, "teacherId")] = M.teacherGone;
    }
  });

  return Object.keys(errors).length > 0 ? errors : null;
}

/** A saved row of an assign. */
export type SavedItem = { id: number; subjectId: number; teacherId: string };

/** How an update changes the saved rows. */
export type ItemChanges = {
  /** Rows whose subject was removed. */
  remove: number[];
  /** Rows that stay, with a new teacher. */
  retarget: { id: number; teacherId: string }[];
  /** Subjects that are new to the assign. */
  create: SubjectTeacher[];
};

/**
 * Compares the rows by subject, so a row that stays keeps its id: later
 * modules (routines, exams) will point at the rows.
 */
export function diffItems(
  saved: readonly SavedItem[],
  wanted: readonly SubjectTeacher[],
): ItemChanges {
  const wantedBySubject = new Map(wanted.map((w) => [w.subjectId, w]));
  const savedSubjects = new Set(saved.map((s) => s.subjectId));
  const remove: number[] = [];
  const retarget: { id: number; teacherId: string }[] = [];
  for (const item of saved) {
    const next = wantedBySubject.get(item.subjectId);
    if (!next) remove.push(item.id);
    else if (next.teacherId !== item.teacherId) {
      retarget.push({ id: item.id, teacherId: next.teacherId });
    }
  }
  const create = wanted.filter((w) => !savedSubjects.has(w.subjectId));
  return { remove, retarget, create };
}

/** "Physics (104)": how a subject is named in the form and the popup. */
export function subjectLabel(name: string, code: string): string {
  return `${name} (${code})`;
}
