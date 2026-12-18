// A-21/A-22 Exam Assign (PRD §4, BR-E2, OQ-15): the pure rules, shared by
// the form (in the browser) and the server actions. Marks are Decimal
// (Prisma's browser build of decimal.js), never floats: 33.5 + 66.5 is
// 100.00 exactly. An assign is one exam type x class-section x subject; the
// Add page makes one per exam type x section x subject chosen, each with the
// subject's mark distribution (rows of Title + Marks).
import { Prisma } from "@/generated/prisma/browser";
import { normalizeName } from "@/lib/name-status";
import { parseRecordId } from "@/lib/record";
import { classSectionName } from "@/features/routines/class-routine/rules";

/** A Decimal of the browser build: the browser namespace has no type for it. */
export type Decimal = InstanceType<typeof Prisma.Decimal>;

export const TITLE_MAX_LENGTH = 50;
/** The most mark rows one subject can have. */
export const MAX_PARTS = 10;
/** A total (the sum of a subject's marks) is at most this. */
export const TOTAL_MAX = 1000;
/** The first row of a new card (Exam Assign Add 2.png). */
export const DEFAULT_PART_TITLE = "Written";

export const EXAM_ASSIGN_MESSAGES = {
  typesRequired: "Select at least one exam type",
  classRequired: "Select a class",
  sectionsRequired: "Select at least one section",
  subjectsRequired: "Select at least one subject",
  noCommonSubjects:
    "The selected sections have no subjects in common in Subject Assign.",
  rowsRequired: "Add at least one mark row",
  tooManyRows: `A subject can have at most ${MAX_PARTS} mark rows`,
  titleRequired: "Title is required",
  titleTooLong: `Title must be ${TITLE_MAX_LENGTH} characters or less`,
  titleRepeated: (subject: string) =>
    `Each title can be used once in ${subject}`,
  markInvalid: "Marks must be a number greater than 0",
  markDecimals: "Marks can have at most 2 decimals",
  totalTooHigh: `Total Mark can't be more than ${TOTAL_MAX}`,
  /** Nothing is saved when any combination exists already. */
  duplicates: (labels: readonly string[]) =>
    `Already assigned, so nothing was saved: ${labels.join("; ")}.`,
  typeGone: "A selected exam type is no longer available",
  classGone: "The selected class is no longer available",
  sectionGone: "A selected section is no longer available for this class",
  subjectNotAssigned: (subject: string, classSection: string) =>
    `${subject} is not in the Subject Assign of ${classSection}.`,
  created: (count: number) =>
    `${count} exam ${count === 1 ? "assign" : "assigns"} created successfully`,
  updated: "Exam assign updated successfully",
  deleted: "Exam assign deleted successfully",
  willCreate: (count: number) =>
    `Creates ${count} exam ${count === 1 ? "assign" : "assigns"}`,
  confirmDelete: (label: string) => `Delete ${label}?`,
  deleteDetail: "Its mark distribution is deleted too.",
  loadSubjectsFailed: "We couldn't load the subjects. Please try again.",
  loadingSubjects: "Loading subjects…",
  noSubjectFound: "No subject found",
  noExamTypeFound: "No exam type found",
  noSections: "This class has no sections in Class Setup.",
  totalLabel: (total: string) => `Total Mark: ${total}`,
  /** The guard on Subject Assign (BR-G3). */
  subjectHasAssigns: (subject: string, classSection: string) =>
    `${subject} has exam assigns in ${classSection}. Delete them first.`,
  /** An assign with a marks register (A-24) is locked: no delete, no new parts. */
  hasMarks:
    "This exam assign has marks in Marks Register and can't be deleted. Delete its marks register first.",
  marksLocked:
    "Marks are entered for this exam assign, so its mark distribution can't be changed.",
} as const;

const M = EXAM_ASSIGN_MESSAGES;

// ---------------------------------------------------------------- Combinations

export type Combination = {
  examTypeId: number;
  sectionId: number;
  subjectId: number;
};

/**
 * Every exam type x section x subject, in the order chosen (types first,
 * then sections, then subjects): what one save creates. Any empty list
 * gives none.
 */
export function combinations(
  examTypeIds: readonly number[],
  sectionIds: readonly number[],
  subjectIds: readonly number[],
): Combination[] {
  return examTypeIds.flatMap((examTypeId) =>
    sectionIds.flatMap((sectionId) =>
      subjectIds.map((subjectId) => ({ examTypeId, sectionId, subjectId })),
    ),
  );
}

/**
 * The subjects every chosen section has (each list is a section's Subject
 * Assign), in the first list's order. No sections: none.
 */
export function commonSubjects<T extends { id: number }>(
  subjectsBySection: readonly (readonly T[])[],
): T[] {
  const [first, ...rest] = subjectsBySection;
  if (!first) return [];
  return first.filter((subject) =>
    rest.every((list) => list.some((other) => other.id === subject.id)),
  );
}

/** "Final Exam · One (A) · English": an assign, as messages and dialogs name it. */
export function assignLabel(names: {
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
}): string {
  return [
    names.examTypeName,
    classSectionName(names.className, names.sectionName),
    names.subjectName,
  ].join(" · ");
}

// ---------------------------------------------------------------- Marks

export type MarkProblem = "invalid" | "decimals";

/**
 * A mark as typed ("70", "33.5"), as a Decimal: a number greater than 0 with
 * at most 2 decimals; otherwise what is wrong with it.
 */
export function parseMark(text: string): Decimal | MarkProblem {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match) return "invalid";
  if ((match[2] ?? "").length > 2) return "decimals";
  const mark = new Prisma.Decimal(match[0]);
  return mark.gt(0) ? mark : "invalid";
}

/** The message for a mark, or null when it is fine. */
export function markMessage(text: string): string | null {
  const mark = parseMark(text);
  if (mark === "invalid") return M.markInvalid;
  if (mark === "decimals") return M.markDecimals;
  return null;
}

/** The sum of the marks that are fine (the others have their own message). */
export function totalOf(marks: readonly string[]): Decimal {
  return marks.reduce((sum, text) => {
    const mark = parseMark(text);
    return typeof mark === "string" ? sum : sum.plus(mark);
  }, new Prisma.Decimal(0));
}

/** "100" for a whole number, "33.50" otherwise (Exam Assign 2.png). */
export function markLabel(mark: Decimal | string): string {
  const fixed = new Prisma.Decimal(mark).toFixed(2);
  return fixed.endsWith(".00") ? fixed.slice(0, -3) : fixed;
}

/** A title as saved: trimmed, runs of spaces made one, the case kept. */
export function normalizeTitle(title: string): string {
  return normalizeName(title);
}

/** How titles compare: ignoring case and extra spaces. */
function titleKey(title: string): string {
  return normalizeTitle(title).toLowerCase();
}

/** A mark row as the form holds it. */
export type PartInput = { title: string; mark: string };

export type CardProblems = {
  /** The repeated titles: the later row's index gets the message. */
  titles: Map<number, string>;
  /** The total is over TOTAL_MAX. */
  total: string | null;
};

/**
 * The checks of one subject's card that span its rows: each title once
 * (ignoring case and spaces), and the total at most TOTAL_MAX.
 */
export function cardProblems(
  parts: readonly PartInput[],
  subjectName: string,
): CardProblems {
  const titles = new Map<number, string>();
  const seen = new Set<string>();
  parts.forEach((part, index) => {
    const key = titleKey(part.title);
    if (key === "") return;
    if (seen.has(key)) titles.set(index, M.titleRepeated(subjectName));
    seen.add(key);
  });
  const total = totalOf(parts.map((part) => part.mark));
  return { titles, total: total.gt(TOTAL_MAX) ? M.totalTooHigh : null };
}

/**
 * cardProblems as form field errors: "{prefix}.parts.{row}.title" for a
 * repeated title, "{prefix}.parts" for the total. The prefix is
 * "subjects.0" on the Add page and "" on the Edit page.
 */
export function cardFieldErrors(
  prefix: string,
  parts: readonly PartInput[],
  subjectName: string,
): Record<string, string> {
  const { titles, total } = cardProblems(parts, subjectName);
  const at = (path: string) => (prefix ? `${prefix}.${path}` : path);
  const errors: Record<string, string> = {};
  for (const [index, message] of titles) {
    errors[at(`parts.${index}.title`)] = message;
  }
  if (total) errors[at("parts")] = total;
  return errors;
}

// ---------------------------------------------------------------- List

/** The list's filters in the URL: ?class=&section=&type=&subject=&q=. */
export const FILTER_PARAM = {
  class: "class",
  section: "section",
  type: "type",
  subject: "subject",
} as const;

export const SEARCH_MAX_LENGTH = 100;
/** More words than this are not searched. */
const SEARCH_MAX_WORDS = 5;

export type ExamAssignFilter = {
  classId: number | null;
  /** Only with a class: a section is chosen within the class. */
  sectionId: number | null;
  examTypeId: number | null;
  subjectId: number | null;
  /** The keyword's words; each must match the assign somewhere. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** The list's filters, from its URL; anything odd is ignored. */
export function parseExamAssignFilter(params: {
  [key: string]: string | string[] | undefined;
}): ExamAssignFilter {
  const classId = parseRecordId(first(params[FILTER_PARAM.class]));
  const sectionId =
    classId === null
      ? null
      : parseRecordId(first(params[FILTER_PARAM.section]));
  const words = first(params.q)
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, SEARCH_MAX_WORDS);
  return {
    classId,
    sectionId,
    examTypeId: parseRecordId(first(params[FILTER_PARAM.type])),
    subjectId: parseRecordId(first(params[FILTER_PARAM.subject])),
    words,
  };
}

/** The filters' choices: what this session's assigns use. */
export type ExamAssignFilterChoices = {
  classes: readonly { id: number; sections: readonly { id: number }[] }[];
  examTypes: readonly { id: number }[];
  subjects: readonly { id: number }[];
};

/**
 * The filter without an id its select doesn't offer (an old link, a
 * made-up id): it is ignored, as text is, so the selects always show what
 * the rows are filtered by.
 */
export function withKnownChoices(
  filter: ExamAssignFilter,
  choices: ExamAssignFilterChoices,
): ExamAssignFilter {
  const has = (list: readonly { id: number }[], id: number | null) =>
    id !== null && list.some((item) => item.id === id) ? id : null;
  const schoolClass = choices.classes.find((c) => c.id === filter.classId);
  return {
    ...filter,
    classId: schoolClass ? schoolClass.id : null,
    sectionId: schoolClass ? has(schoolClass.sections, filter.sectionId) : null,
    examTypeId: has(choices.examTypes, filter.examTypeId),
    subjectId: has(choices.subjects, filter.subjectId),
  };
}

// ---------------------------------------------------------------- Saving

type Status = "ACTIVE" | "INACTIVE";

/** What the database says about the Add page's choices (read in the save). */
export type ExamAssignFacts = {
  examTypes: readonly { id: number; name: string; status: Status }[];
  schoolClass: {
    name: string;
    status: Status;
    /** null: the class has no Class Setup. */
    setupStatus: Status | null;
    linkedSectionIds: readonly number[];
  } | null;
  sections: readonly { id: number; name: string; status: Status }[];
  /** Each section's subjects in this session's active Subject Assign. */
  assignedSubjectIds: ReadonlyMap<number, readonly number[]>;
  subjects: readonly { id: number; name: string; status: Status }[];
};

/** The Add page's values, as the schema parses them. */
export type ExamAssignChoices = {
  examTypeIds: readonly number[];
  classId: number;
  sectionIds: readonly number[];
  subjects: readonly { subjectId: number; parts: readonly PartInput[] }[];
};

/**
 * The problems of a save before any duplicate is looked for, as form field
 * errors; null when there are none. The exam types must be active, the
 * class and its Class Setup active, each section active and linked to the
 * class, each subject active and in the active Subject Assign of EVERY
 * chosen section, and each card's rows fine together (cardFieldErrors).
 */
export function examAssignProblems(
  choices: ExamAssignChoices,
  facts: ExamAssignFacts,
): Record<string, string> | null {
  const errors: Record<string, string> = {};
  const activeType = (id: number) =>
    facts.examTypes.some((type) => type.id === id && type.status === "ACTIVE");
  if (!choices.examTypeIds.every(activeType)) errors.examTypeIds = M.typeGone;

  const schoolClass = facts.schoolClass;
  const classOpen =
    schoolClass !== null &&
    schoolClass.status === "ACTIVE" &&
    schoolClass.setupStatus === "ACTIVE";
  if (!classOpen) errors.classId = M.classGone;

  const sectionOpen = (id: number) =>
    schoolClass !== null &&
    schoolClass.linkedSectionIds.includes(id) &&
    facts.sections.some((s) => s.id === id && s.status === "ACTIVE");
  if (!choices.sectionIds.every(sectionOpen)) errors.sectionIds = M.sectionGone;

  choices.subjects.forEach((card, index) => {
    const subject = facts.subjects.find((s) => s.id === card.subjectId);
    const name = subject?.name ?? "This subject";
    const missingIn = choices.sectionIds.find(
      (sectionId) =>
        !(facts.assignedSubjectIds.get(sectionId) ?? []).includes(
          card.subjectId,
        ),
    );
    if (!subject || subject.status !== "ACTIVE" || missingIn !== undefined) {
      const sectionName =
        facts.sections.find(
          (s) => s.id === (missingIn ?? choices.sectionIds[0]),
        )?.name ?? "";
      errors[`subjects.${index}.subjectId`] = M.subjectNotAssigned(
        name,
        classSectionName(schoolClass?.name ?? "", sectionName),
      );
    }
    Object.assign(
      errors,
      cardFieldErrors(`subjects.${index}`, card.parts, name),
    );
  });
  return Object.keys(errors).length > 0 ? errors : null;
}

/**
 * The combinations that are assigned already, named in the order they would
 * have been made: "Final Exam · One (A) · English".
 */
export function duplicateLabels(
  wanted: readonly Combination[],
  existing: readonly Combination[],
  names: {
    className: string;
    examTypeName: (id: number) => string;
    sectionName: (id: number) => string;
    subjectName: (id: number) => string;
  },
): string[] {
  const same = (a: Combination, b: Combination) =>
    a.examTypeId === b.examTypeId &&
    a.sectionId === b.sectionId &&
    a.subjectId === b.subjectId;
  return wanted
    .filter((combination) => existing.some((row) => same(row, combination)))
    .map((combination) =>
      assignLabel({
        examTypeName: names.examTypeName(combination.examTypeId),
        className: names.className,
        sectionName: names.sectionName(combination.sectionId),
        subjectName: names.subjectName(combination.subjectId),
      }),
    );
}

// ---------------------------------------------------------------- Guards

/** A subject with exam assigns of a class-section (in one session). */
export type AssignedSubject = { subjectId: number; subjectName: string };

/**
 * BR-G3: an exam assign's subject comes from its class-section's Subject
 * Assign, so an edit or delete of the assign may not take away a subject
 * with exam assigns. Names the first such subject by name: "English has
 * exam assigns in One (A). Delete them first."; null when none is left
 * behind. `keptSubjectIds` is empty for a delete, or an edit that moves the
 * assign to another class-section.
 */
export function assignsLeftBehind(
  assigned: readonly AssignedSubject[],
  keptSubjectIds: readonly number[],
  classSection: string,
): string | null {
  const [first] = assigned
    .filter((subject) => !keptSubjectIds.includes(subject.subjectId))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  return first === undefined
    ? null
    : M.subjectHasAssigns(first.subjectName, classSection);
}
