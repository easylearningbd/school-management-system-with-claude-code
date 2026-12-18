// A-23/A-24, T-08/T-09 Marks Register (PRD §4, BR-E3): the pure rules,
// shared by the grid (in the browser) and the server actions. A student's
// row is complete (every part has a mark), Absent (no part marks, 0) or
// blank (not entered yet: nothing is saved). A partly filled row is an
// error; a blank input is never saved as 0. Marks are Decimal, never floats.
import { Prisma } from "@/generated/prisma/browser";
import { assignLabel, markLabel, type Decimal } from "../exam-assign/rules";

export type { Decimal } from "../exam-assign/rules";
// The list's filters are the Exam Assign list's: class, section, exam type,
// subject and keyword, in the URL.
export {
  FILTER_PARAM,
  parseExamAssignFilter as parseMarksRegisterFilter,
  SEARCH_MAX_LENGTH,
  withKnownChoices,
  type ExamAssignFilter as MarksRegisterFilter,
} from "../exam-assign/rules";

export const MARKS_REGISTER_MESSAGES = {
  classRequired: "Select a class",
  sectionRequired: "Select a section",
  examTypeRequired: "Select an exam type",
  subjectRequired: "Select a subject",
  markRequired: "Enter a mark",
  markNegative: "Marks can't be negative",
  markDecimals: "Marks can have at most 2 decimals",
  markTooHigh: (title: string, max: Decimal | string) =>
    `${title} can't be more than ${markLabel(max)}`,
  noneEntered: "Enter marks for at least one student",
  fixRows: (count: number) =>
    `Fix the marks of ${count} ${count === 1 ? "student" : "students"}`,
  noExamTypes: "No exam assigned for this class and section yet.",
  noStudents: "No active students in this class and section.",
  alreadyEntered: (subject: string) =>
    `Marks for ${subject} are already entered. You are editing them now.`,
  stale: "Someone else saved these marks just now. Reload to see them.",
  gridChanged:
    "The students or the mark distribution changed meanwhile. Reload and try again.",
  loadFailed: "We couldn't load this. Please try again.",
  loading: "Loading…",
  notInClass: "(Not in class)",
  absent: "Absent",
  notEntered: "Not entered",
  created: "Marks register created successfully",
  updated: "Marks register updated successfully",
  deleted: "Marks register deleted successfully",
  confirmDelete: (label: string) => `Delete the marks of ${label}?`,
  deleteDetail: "Every student's marks for this subject are deleted.",
  viewTitle: "Student & Mark",
} as const;

const M = MARKS_REGISTER_MESSAGES;

/** "Final Exam · Three (B) · English": a register is named by its assign. */
export const registerLabel = assignLabel;

/** "Adolfo Lawson - (2023316)", as the grid's first column shows a student. */
export function studentLabel(student: {
  firstName: string;
  lastName: string;
  admissionNo: string;
}): string {
  return `${student.firstName} ${student.lastName} - (${student.admissionNo})`;
}

/** "77 / 100": obtained of full, two decimals only when needed. */
export function obtainedOfLabel(
  obtained: Decimal | string,
  full: Decimal | string,
): string {
  return `${markLabel(obtained)} / ${markLabel(full)}`;
}

// ---------------------------------------------------------------- One mark

export type MarkProblem = "invalid" | "negative" | "decimals";

/**
 * A typed mark: "" (not entered), a problem, or its Decimal. Digits with an
 * optional point ("60", "12.5", ".5"); a minus sign is "negative"; more
 * than 2 decimals is "decimals"; anything else is "invalid".
 */
export function parseObtainedMark(text: string): "" | MarkProblem | Decimal {
  const value = text.trim();
  if (value === "") return "";
  if (value.startsWith("-")) return "negative";
  const match = /^(\d*)(?:\.(\d*))?$/.exec(value);
  if (!match || !/\d/.test(value)) return "invalid";
  if ((match[2] ?? "").length > 2) return "decimals";
  return new Prisma.Decimal(`${match[1] || "0"}.${match[2] || "0"}`);
}

/** A part of the assign as the grid checks it: its title and full mark. */
export type GridPart = { id: number; title: string; mark: Decimal | string };

/**
 * What is wrong with one filled mark of `part`, or null: negative, too many
 * decimals, over the part's mark ("Written can't be more than 70"), or not
 * a number. A blank one is the row's business (rowState).
 */
export function markProblem(text: string, part: GridPart): string | null {
  const mark = parseObtainedMark(text);
  if (mark === "") return null;
  if (mark === "negative") return M.markNegative;
  if (mark === "decimals") return M.markDecimals;
  if (mark === "invalid") return M.markRequired;
  return mark.gt(part.mark) ? M.markTooHigh(part.title, part.mark) : null;
}

// ---------------------------------------------------------------- One row

export type RowState = "complete" | "absent" | "blank" | "partial";

/** Absent wins; otherwise how many of the row's inputs are filled. */
export function rowState(row: {
  absent: boolean;
  marks: readonly string[];
}): RowState {
  if (row.absent) return "absent";
  const filled = row.marks.filter((mark) => mark.trim() !== "").length;
  if (filled === 0) return "blank";
  return filled === row.marks.length ? "complete" : "partial";
}

/** The sum of a complete row's marks, as a Decimal (0 for nothing valid). */
export function obtainedOf(marks: readonly string[]): Decimal {
  return marks.reduce((sum, text) => {
    const mark = parseObtainedMark(text);
    return typeof mark === "string" ? sum : sum.plus(mark);
  }, new Prisma.Decimal(0));
}

// ---------------------------------------------------------------- The grid

/** A row as the form sends it: the marks in the parts' order, with their ids. */
export type GridRowInput = {
  studentId: number;
  absent: boolean;
  marks: readonly { partId: number; mark: string }[];
};

/** The field key of one mark input: "rows.3.marks.1.mark". */
export function markKey(row: number, part: number): string {
  return `rows.${row}.marks.${part}.mark`;
}

export type GridCheck = {
  /** One message per mark input that is wrong, by markKey. */
  fieldErrors: Record<string, string>;
  /** How many rows have at least one wrong input. */
  badRows: number;
  /** How many rows are entered (complete, Absent or partly filled). */
  entered: number;
};

/**
 * Every row's marks against the assign's parts (in order): an Absent row is
 * fine whatever it holds (its marks are not saved); a blank row is skipped;
 * in a partly filled row each empty input needs "Enter a mark"; each filled
 * input must be a mark from 0 to its part's, with at most 2 decimals.
 */
export function checkGrid(
  rows: readonly GridRowInput[],
  parts: readonly GridPart[],
): GridCheck {
  const fieldErrors: Record<string, string> = {};
  let badRows = 0;
  let entered = 0;
  rows.forEach((row, rowIndex) => {
    const texts = parts.map((_, index) => row.marks[index]?.mark ?? "");
    const state = rowState({ absent: row.absent, marks: texts });
    if (state === "blank") return;
    entered += 1;
    if (state === "absent") return;
    let bad = false;
    parts.forEach((part, partIndex) => {
      const text = texts[partIndex] ?? "";
      const message =
        text.trim() === "" ? M.markRequired : markProblem(text, part);
      if (message) {
        fieldErrors[markKey(rowIndex, partIndex)] = message;
        bad = true;
      }
    });
    if (bad) badRows += 1;
  });
  return { fieldErrors, badRows, entered };
}

/** The message over the grid, or null: "Fix the marks of 3 students" first. */
export function gridMessage(check: GridCheck): string | null {
  if (check.badRows > 0) return M.fixRows(check.badRows);
  if (check.entered === 0) return M.noneEntered;
  return null;
}

/**
 * Whether every row sends exactly the assign's parts, in order. A form
 * loaded before the distribution changed sends other ids: it must reload.
 */
export function partsMatch(
  rows: readonly GridRowInput[],
  parts: readonly { id: number }[],
): boolean {
  return rows.every(
    (row) =>
      row.marks.length === parts.length &&
      row.marks.every((mark, index) => mark.partId === parts[index]?.id),
  );
}

/** Whether every row is a different student the grid offers. */
export function studentsMatch(
  rows: readonly GridRowInput[],
  allowed: ReadonlySet<number>,
): boolean {
  const seen = new Set<number>();
  for (const row of rows) {
    if (!allowed.has(row.studentId) || seen.has(row.studentId)) return false;
    seen.add(row.studentId);
  }
  return true;
}

/** An entry to save: Absent, or a complete row with its marks and total. */
export type EntryToSave = {
  studentId: number;
  isAbsent: boolean;
  /** "85.00": the sum of the parts as text, for the DECIMAL column. */
  obtainedTotal: string;
  parts: { examAssignPartId: number; mark: string }[];
};

/**
 * The entries a checked grid saves: blank rows are skipped, an Absent row
 * has no parts and 0, a complete row's total is computed here (the client
 * never sends one). Call only when checkGrid found nothing wrong.
 */
export function entriesToSave(
  rows: readonly GridRowInput[],
  parts: readonly GridPart[],
): EntryToSave[] {
  return rows.flatMap((row): EntryToSave[] => {
    const texts = parts.map((_, index) => row.marks[index]?.mark ?? "");
    const state = rowState({ absent: row.absent, marks: texts });
    if (state === "absent") {
      return [
        {
          studentId: row.studentId,
          isAbsent: true,
          obtainedTotal: "0.00",
          parts: [],
        },
      ];
    }
    const marks = texts.map(parseObtainedMark);
    // Blank, partly filled or wrong rows are never saved.
    if (state !== "complete" || !marks.every(isDecimal)) return [];
    return [
      {
        studentId: row.studentId,
        isAbsent: false,
        obtainedTotal: obtainedOf(texts).toFixed(2),
        parts: parts.map((part, index) => ({
          examAssignPartId: part.id,
          mark: (marks[index] ?? new Prisma.Decimal(0)).toFixed(2),
        })),
      },
    ];
  });
}

function isDecimal(value: "" | MarkProblem | Decimal): value is Decimal {
  return typeof value !== "string";
}
