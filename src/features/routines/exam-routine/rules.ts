// Exam Routine business rules (PRD §7.4 BR-R4, BR-G2, BR-G6; OQ-3). Pure:
// the server actions read the facts from the database and these decide, so
// the tests need no database.
//
// An exam is every exam_routine row with the same session, class, section and
// exam type; a row is one date with its papers. BR-R4, each rule also a
// unique index so a race can't break it:
//   1. one routine per session, class, section, exam type and date;
//   2. a time slot once per routine date;
//   3. a subject once per exam;
//   4. a room once per date and slot;
//   5. a class-section at most one paper per date and slot, across exam types.
// Exams aren't checked against the weekly class routine: classes stop then.
import type { FieldErrors } from "@/lib/action-result";
import { formatCalendarDate, fromIsoDate } from "@/lib/format";
import type { RecordStatusValue } from "@/lib/record";
import {
  classSectionName,
  compareSlots,
  fileNamePart,
  slotLabel12,
  slotText,
  type SlotTimes,
} from "../class-routine/rules";

// ---------------------------------------------------------------- Dates

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** "2026-11-22" → "22 Nov 2026" (BR-G6). */
export function examDateLabel(isoDate: string): string {
  return formatCalendarDate(fromIsoDate(isoDate));
}

/** "2026-11-22" → "Sunday": a calendar date's weekday, read in UTC. */
export function examWeekday(isoDate: string): string {
  return WEEKDAY_NAMES[fromIsoDate(isoDate).getUTCDay()] ?? "";
}

/** "a Final Exam", "an Annual Exam": an exam type inside a sentence. */
function withArticle(name: string): string {
  return `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`;
}

// ---------------------------------------------------------------- Messages

export const EXAM_ROUTINE_MESSAGES = {
  classRequired: "Class is required",
  sectionRequired: "Section is required",
  typeRequired: "Type is required",
  dateRequired: "Date is required",
  dateInvalid: "Enter the date as YYYY-MM-DD",
  rowsRequired: "Add at least one subject",
  subjectRequired: "Subject is required",
  timeRequired: "Time is required",
  roomRequired: "Room is required",
  timeRepeated: "Each time can be used once on this date",
  subjectRepeated: "Each subject can be used once",
  tooManyRows: "There are more subjects than exam time slots",
  classGone: "The selected class is no longer available",
  sectionGone: "The selected section is no longer available",
  typeGone: "The selected exam type is no longer available",
  timeGone: "The selected time is no longer available",
  subjectGone: "The selected subject is no longer available",
  roomGone: "The selected room is no longer available",
  subjectNotAssigned: (classSection: string) =>
    `This subject is not in the Subject Assign of ${classSection}.`,
  noSubjectAssign: (classSection: string) =>
    `No subjects are assigned to ${classSection}. Add them in Subject Assign first.`,
  /** Rule 1, under Date. */
  dayTaken: (classSection: string, examType: string, date: string) =>
    `${classSection} already has ${withArticle(examType)} routine on ${date}. Edit that one instead.`,
  /** Rule 3, a subject on another date of the same exam. */
  subjectInExam: (
    subject: string,
    examType: string,
    classSection: string,
    date: string,
  ) =>
    `${subject} is already in the ${examType} of ${classSection} on ${date}.`,
  /** Rule 4. */
  roomBooked: (
    roomNo: string,
    date: string,
    slot: string,
    classSection: string,
    examType: string,
  ) =>
    `Room ${roomNo} is already booked on ${date} at ${slot} (${classSection}, ${examType}).`,
  /** Rule 5. */
  classBusy: (
    classSection: string,
    subject: string,
    examType: string,
    date: string,
    slot: string,
  ) =>
    `${classSection} already has ${subject} (${examType}) on ${date} at ${slot}.`,
  timeTaken: "This time was just taken. Refresh and try again.",
  noSlots:
    "No exam time slots yet. Add them in Academic ▸ Time Schedule (type Exam).",
  noSubjectsHint: "No subjects are assigned to this class and section yet.",
  routineGone: "This exam routine no longer exists",
  checkFields: "Check the highlighted fields.",
  saveFailed: "We couldn't save the exam routine. Please try again.",
  deleteFailed: "We couldn't delete the exam routine. Please try again.",
  loadFailed: "We couldn't load the exam routine. Please try again.",
  pdfFailed: "We couldn't make the PDF. Please try again.",
  created: "Exam routine created successfully",
  updated: "Exam routine updated successfully",
  deleted: "Exam routine deleted successfully",
  confirmDelete: (examType: string, classSection: string, date: string) =>
    `Delete the ${examType} routine of ${classSection} on ${date}?`,
  deleteDetail: "Its papers are deleted too.",
  notEnrolled: "You are not enrolled in a class this session.",
  noRoutineForType: "No exam routine found for this exam type",
  /** The guard on Subject Assign (BR-G3). */
  subjectInRoutine: (subject: string, examType: string, classSection: string) =>
    `${subject} is in the ${examType} routine of ${classSection}. Remove it there first.`,
} as const;

const M = EXAM_ROUTINE_MESSAGES;

// ---------------------------------------------------------------- Facts

/** The class, section, exam type and date of a routine; the date as "YYYY-MM-DD". */
export type ExamGroup = {
  classId: number;
  sectionId: number;
  examTypeId: number;
  examDate: string;
};

/** One paper of the form: a subject at an Exam slot in a room. */
export type ExamRow = {
  subjectId: number;
  timeScheduleId: number;
  classRoomId: number;
};

export type ExamSlotFact = SlotTimes & {
  id: number;
  type: "CLASS" | "EXAM";
  status: RecordStatusValue;
};

/** A paper of another routine, with the names the messages need. */
export type OtherPaper = {
  classId: number;
  sectionId: number;
  timeScheduleId: number;
  classRoomId: number;
  subjectId: number;
  examDate: string;
  className: string;
  sectionName: string;
  examTypeName: string;
  subjectName: string;
  roomNo: string;
};

/** What the database says about a save, read in its transaction. */
export type ExamFacts = {
  className: string | null;
  sectionName: string | null;
  /** The class is active and has an active Class Setup. */
  classOpen: boolean;
  /** The section is active and linked in that Class Setup. */
  sectionOpen: boolean;
  examType: { id: number; name: string; status: RecordStatusValue } | null;
  /** The session's Subject Assign of the class-section. */
  assign: {
    status: RecordStatusValue;
    items: {
      subjectId: number;
      subjectName: string;
      subjectStatus: RecordStatusValue;
    }[];
  } | null;
  slots: readonly ExamSlotFact[];
  rooms: readonly { id: number; roomNo: string; status: RecordStatusValue }[];
  /** The routine being edited: its exam type and rooms stay valid while inactive. */
  saved: { examTypeId: number; classRoomIds: readonly number[] } | null;
  /** Rule 1: another routine of this exam already has this date. */
  sameDayTaken: boolean;
  /** Rule 3: the papers of this exam's other dates. */
  examPapers: readonly OtherPaper[];
  /** Rules 4 and 5: every other routine's papers on this date. */
  datePapers: readonly OtherPaper[];
};

export type ExamField =
  "classId" | "sectionId" | "examTypeId" | "examDate" | "rows";

export type ExamProblem = { field: ExamField | null; message: string };

export type ExamPlan =
  | { ok: true }
  | { ok: false; problem: ExamProblem | null; rowErrors: FieldErrors };

/** The key of a class-section in the form's subject lists. */
export function examSubjectsKey(classId: number, sectionId: number): string {
  return `${classId}:${sectionId}`;
}

/** The field a row's message goes under, as the form names it. */
export function examRowField(
  index: number,
  field: keyof ExamRow,
): `rows.${number}.${keyof ExamRow}` {
  return `rows.${index}.${field}`;
}

/** "Three (B)", or "the class" while a name is missing. */
function factsClassSection(facts: ExamFacts): string {
  return facts.className && facts.sectionName
    ? classSectionName(facts.className, facts.sectionName)
    : "this class and section";
}

/** The active Exam slots, by start time. */
export function activeExamSlots<T extends ExamSlotFact>(
  slots: readonly T[],
): T[] {
  return slots
    .filter((slot) => slot.type === "EXAM" && slot.status === "ACTIVE")
    .sort(compareSlots);
}

/**
 * The problem of the routine as a whole, or null: the class, section and
 * exam type must be open (a saved exam type stays valid while inactive),
 * there must be Exam slots and a Subject Assign, and rule 1.
 */
export function examGroupProblem(
  group: ExamGroup,
  facts: ExamFacts,
): ExamProblem | null {
  if (facts.className === null || !facts.classOpen) {
    return { field: "classId", message: M.classGone };
  }
  if (facts.sectionName === null || !facts.sectionOpen) {
    return { field: "sectionId", message: M.sectionGone };
  }
  const keepsType = facts.saved?.examTypeId === group.examTypeId;
  if (
    facts.examType === null ||
    (facts.examType.status !== "ACTIVE" && !keepsType)
  ) {
    return { field: "examTypeId", message: M.typeGone };
  }
  if (activeExamSlots(facts.slots).length === 0) {
    return { field: "rows", message: M.noSlots };
  }
  if (facts.assign === null || facts.assign.status !== "ACTIVE") {
    return {
      field: "rows",
      message: M.noSubjectAssign(factsClassSection(facts)),
    };
  }
  if (facts.sameDayTaken) {
    return {
      field: "examDate",
      message: M.dayTaken(
        factsClassSection(facts),
        facts.examType.name,
        examDateLabel(group.examDate),
      ),
    };
  }
  return null;
}

/**
 * Each row's problems, keyed "rows.N.field" (one message per field): the
 * subject must be an active subject of the Subject Assign, the time an
 * active Exam slot, the room active (a saved one stays valid), then rules
 * 3, 5 and 4 against the other routines' papers.
 */
export function examRowErrors(
  group: ExamGroup,
  rows: readonly ExamRow[],
  facts: ExamFacts,
): FieldErrors {
  const errors: FieldErrors = {};
  const classSection = factsClassSection(facts);
  const examTypeName = facts.examType?.name ?? "exam";
  const date = examDateLabel(group.examDate);
  const keptRooms = new Set(facts.saved?.classRoomIds ?? []);

  rows.forEach((row, index) => {
    const put = (field: keyof ExamRow, message: string) => {
      const key = examRowField(index, field);
      if (!(key in errors)) errors[key] = message;
    };

    const item = facts.assign?.items.find(
      (entry) => entry.subjectId === row.subjectId,
    );
    if (!item) put("subjectId", M.subjectNotAssigned(classSection));
    else if (item.subjectStatus !== "ACTIVE") put("subjectId", M.subjectGone);

    const slot = facts.slots.find((entry) => entry.id === row.timeScheduleId);
    const slotOk =
      slot !== undefined && slot.type === "EXAM" && slot.status === "ACTIVE";
    if (!slotOk) put("timeScheduleId", M.timeGone);

    const room = facts.rooms.find((entry) => entry.id === row.classRoomId);
    if (
      room === undefined ||
      (room.status !== "ACTIVE" && !keptRooms.has(room.id))
    ) {
      put("classRoomId", M.roomGone);
    }

    // Rule 3: the subject on another date of this exam.
    const other = facts.examPapers.find(
      (paper) => paper.subjectId === row.subjectId,
    );
    if (other) {
      put(
        "subjectId",
        M.subjectInExam(
          other.subjectName,
          examTypeName,
          classSection,
          examDateLabel(other.examDate),
        ),
      );
    }
    if (!slot) return;
    const at = slotText(slot);
    // Rule 5: the class-section already sits a paper at this date and time.
    const busy = facts.datePapers.find(
      (paper) =>
        paper.classId === group.classId &&
        paper.sectionId === group.sectionId &&
        paper.timeScheduleId === row.timeScheduleId,
    );
    if (busy) {
      put(
        "timeScheduleId",
        M.classBusy(
          classSection,
          busy.subjectName,
          busy.examTypeName,
          date,
          at,
        ),
      );
    }
    // Rule 4: the room is taken at this date and time.
    const booked = facts.datePapers.find(
      (paper) =>
        paper.classRoomId === row.classRoomId &&
        paper.timeScheduleId === row.timeScheduleId,
    );
    if (booked) {
      put(
        "classRoomId",
        M.roomBooked(
          booked.roomNo,
          date,
          at,
          classSectionName(booked.className, booked.sectionName),
          booked.examTypeName,
        ),
      );
    }
  });
  return errors;
}

/** The whole check of a save: the routine first, then every row. */
export function planExamDay(
  group: ExamGroup,
  rows: readonly ExamRow[],
  facts: ExamFacts,
): ExamPlan {
  const problem = examGroupProblem(group, facts);
  if (problem) return { ok: false, problem, rowErrors: {} };
  const rowErrors = examRowErrors(group, rows, facts);
  return Object.keys(rowErrors).length > 0
    ? { ok: false, problem: null, rowErrors }
    : { ok: true };
}

// ---------------------------------------------------------------- Subject Assign

/** A paper of a class-section's exams, as Subject Assign's guard sees it. */
export type AssignedPaper = {
  subjectId: number;
  subjectName: string;
  examTypeName: string;
};

/**
 * BR-R4 with BR-G3: a paper's subject must be in its class-section's Subject
 * Assign, so an edit or delete of the assign may not take away a subject
 * with papers. Names the first such subject (by name, then exam type):
 * "Math is in the Final Exam routine of Three (B). Remove it there first.";
 * null when none is left behind. `keptSubjectIds` is empty for a delete, or
 * an edit that moves the assign to another class-section.
 */
export function papersLeftBehind(
  papers: readonly AssignedPaper[],
  keptSubjectIds: readonly number[],
  classSection: string,
): string | null {
  const [first] = papers
    .filter((paper) => !keptSubjectIds.includes(paper.subjectId))
    .sort(
      (a, b) =>
        a.subjectName.localeCompare(b.subjectName) ||
        a.examTypeName.localeCompare(b.examTypeName),
    );
  return first === undefined
    ? null
    : M.subjectInRoutine(first.subjectName, first.examTypeName, classSection);
}

// ---------------------------------------------------------------- Races

/** The unique index of each rule (the migration's names). */
export const EXAM_INDEX = {
  day: "uq_exam_routine_day",
  routineSlot: "uq_paper_routine_slot",
  examSubject: "uq_paper_exam_subject",
  roomSlot: "uq_paper_room_slot",
  classSlot: "uq_paper_class_slot",
} as const;

/**
 * A P2002 the checks no longer explain: another save won the race. Rule 1's
 * index points at the date; a paper's index can't say which row, so the
 * message stands for the form.
 */
export function examRaceProblem(index: string | null): ExamProblem {
  return {
    field: index === EXAM_INDEX.day ? "examDate" : null,
    message: M.timeTaken,
  };
}

// ---------------------------------------------------------------- Sheets

/** A paper as the View modal, the student page and the PDF show it. */
export type SheetPaper = {
  examDate: string;
  timeScheduleId: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  roomNo: string;
};

/** By date, then start time, then subject: the View modal's order. */
export function sortPapers<T extends SheetPaper>(papers: readonly T[]): T[] {
  return [...papers].sort(
    (a, b) =>
      a.examDate.localeCompare(b.examDate) ||
      a.startTime.localeCompare(b.startTime) ||
      a.endTime.localeCompare(b.endTime) ||
      a.subjectName.localeCompare(b.subjectName),
  );
}

export type GridColumn = SlotTimes & {
  id: number;
  /** "9:00 AM - 9:59 AM" (BR-G6). */
  label: string;
};

export type GridRow = {
  examDate: string;
  /** "22 Nov 2026" */
  dateLabel: string;
  /** "Sunday" */
  weekday: string;
  /** One cell per column; null prints as "-". */
  cells: (SheetPaper | null)[];
};

/**
 * The PDF's table (PRD S-05): one row per date, earliest first, and one
 * column per Exam slot the exam uses, by start time.
 */
export function examGrid(papers: readonly SheetPaper[]): {
  columns: GridColumn[];
  rows: GridRow[];
} {
  const slots = new Map<number, GridColumn>();
  for (const paper of papers) {
    if (!slots.has(paper.timeScheduleId)) {
      slots.set(paper.timeScheduleId, {
        id: paper.timeScheduleId,
        startTime: paper.startTime,
        endTime: paper.endTime,
        label: slotLabel12(paper),
      });
    }
  }
  const columns = [...slots.values()].sort(compareSlots);
  const dates = [...new Set(papers.map((paper) => paper.examDate))].sort();
  const rows = dates.map((examDate) => ({
    examDate,
    dateLabel: examDateLabel(examDate),
    weekday: examWeekday(examDate),
    cells: columns.map(
      (column) =>
        papers.find(
          (paper) =>
            paper.examDate === examDate && paper.timeScheduleId === column.id,
        ) ?? null,
    ),
  }));
  return { columns, rows };
}

/** "exam-routine-final-exam-three-b.pdf" */
export function examRoutinePdfName(
  examTypeName: string,
  className: string,
  sectionName: string,
): string {
  return `exam-routine-${fileNamePart(examTypeName)}-${fileNamePart(className)}-${fileNamePart(sectionName)}.pdf`;
}
