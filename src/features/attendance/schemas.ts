// The attendance entry pages' forms (A-37, A-38): the Filtering card and
// the entry grid. The same schemas run in the browser (react-hook-form) and
// on the server: the filter's when the page reads the URL, the grid's in
// the save actions (CLAUDE.md §6).
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import type { FieldErrors } from "@/lib/action-result";
import { parseRecordId, recordIdSchema } from "@/lib/record";
import type { AttendanceKind } from "./entities";
import {
  ATTENDANCE_MESSAGES as M,
  isFutureDate,
  ROW_STATUSES,
  type RowStatus,
} from "./rules";

/** BR-T2's date limit and the note's column (VARCHAR 255). */
export const NOTE_MAX_LENGTH = 255;
/** More rows than a class-section can hold are refused unread. */
const MAX_ROWS = 500;

// ---------------------------------------------------------------------------
// The Filtering card: Class, Section, Select Department (daily) or Subject
// (subject), Date. It lives in the URL (?class=&section=&department=
// &subject=&date=).

export const SEARCH_PARAM = {
  class: "class",
  section: "section",
  department: "department",
  subject: "subject",
  date: "date",
} as const;

/** The filter form's values: select and text values, "" for none. */
export type SearchValues = {
  class: string;
  section: string;
  department: string;
  subject: string;
  date: string;
};

/** A search the pages run: checked ids and a past or present date. */
export type AttendanceSearch = {
  classId: number;
  sectionId: number;
  /** Daily only: just this department's students (BR-T4). */
  departmentId: number | null;
  /** Subject only. */
  subjectId: number | null;
  date: string;
};

/** A required record id from a select; `message` when there is none. */
export function requiredId(message: string) {
  return z.string().transform((value, ctx) => {
    const id = parseRecordId(value.trim());
    if (id === null) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return id;
  });
}

const optionalId = z
  .string()
  .transform((value) => (value.trim() === "" ? null : parseRecordId(value)));

/** A calendar date, not after `today` (BR-T2). */
function searchDate(today: string) {
  return z.string().transform((value, ctx) => {
    const date = value.trim();
    if (date === "") {
      ctx.addIssue({ code: "custom", message: M.selectDate });
      return z.NEVER;
    }
    if (!isCalendarDate(date)) {
      ctx.addIssue({ code: "custom", message: M.dateInvalid });
      return z.NEVER;
    }
    if (isFutureDate(date, today)) {
      ctx.addIssue({ code: "custom", message: M.futureDate });
      return z.NEVER;
    }
    return date;
  });
}

/**
 * The Filtering card's schema. `today` is todayAtSchool() where it runs:
 * the browser checks first, the server again.
 */
export function attendanceSearchSchema(kind: AttendanceKind, today: string) {
  return z
    .object({
      class: requiredId(M.selectClass),
      section: requiredId(M.selectSection),
      department: optionalId,
      subject:
        kind === "subject"
          ? requiredId(M.selectSubject)
          : z.string().transform(() => null),
      date: searchDate(today),
    })
    .transform((values): AttendanceSearch => ({
      classId: values.class,
      sectionId: values.section,
      departmentId: kind === "daily" ? values.department : null,
      subjectId: values.subject,
      date: values.date,
    }));
}

/** The choices the Filtering card offers (attendanceOptions). */
export type SearchChoices = {
  classes: readonly {
    id: number;
    sections: readonly { id: number }[];
  }[];
  departments: readonly { id: number }[];
  /** Subject: the subjects of each class-section, keyed "classId-sectionId". */
  subjects: Readonly<Record<string, readonly { id: number }[]>>;
};

export function pairKey(classId: number | string, sectionId: number | string) {
  return `${classId}-${sectionId}`;
}

export type ParsedSearch = {
  /** What the Filtering card shows. */
  values: SearchValues;
  /** The search to run, or null: none yet, or the card shows errors. */
  search: AttendanceSearch | null;
  errors: FieldErrors;
};

/** A URL parameter's first value, cut to 20 characters. */
export function firstParam(value: string | string[] | undefined): string {
  return ((Array.isArray(value) ? value[0] : value) ?? "").slice(0, 20);
}

/**
 * The page's search, from its URL. No class and no section in it: no
 * search yet (Daily shows today's date). Otherwise the card's schema runs
 * as on Search, and a class, section, department or subject the card
 * doesn't offer (an old link, a made-up id) is refused like an empty one,
 * so the rows always match what the card shows.
 */
export function parseAttendanceSearch(
  kind: AttendanceKind,
  params: Record<string, string | string[] | undefined>,
  choices: SearchChoices,
  today: string,
): ParsedSearch {
  const values: SearchValues = {
    class: firstParam(params[SEARCH_PARAM.class]),
    section: firstParam(params[SEARCH_PARAM.section]),
    department:
      kind === "daily" ? firstParam(params[SEARCH_PARAM.department]) : "",
    subject: kind === "subject" ? firstParam(params[SEARCH_PARAM.subject]) : "",
    date: firstParam(params[SEARCH_PARAM.date]),
  };
  if (kind === "daily" && values.date === "") values.date = today;
  if (values.class === "" && values.section === "") {
    return { values, search: null, errors: {} };
  }

  const errors: FieldErrors = {};
  const parsed = attendanceSearchSchema(kind, today).safeParse(values);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (field !== "" && !(field in errors)) errors[field] = issue.message;
    }
    return { values, search: null, errors };
  }

  const search = parsed.data;
  const schoolClass = choices.classes.find((c) => c.id === search.classId);
  if (!schoolClass) {
    return {
      values: { ...values, class: "", section: "", subject: "" },
      search: null,
      errors: { class: M.selectClass },
    };
  }
  if (!schoolClass.sections.some((s) => s.id === search.sectionId)) {
    return {
      values: { ...values, section: "", subject: "" },
      search: null,
      errors: { section: M.selectSection },
    };
  }
  if (
    search.departmentId !== null &&
    !choices.departments.some((d) => d.id === search.departmentId)
  ) {
    // An unknown department narrows nothing: every student is listed.
    values.department = "";
    search.departmentId = null;
  }
  if (
    kind === "subject" &&
    !(choices.subjects[pairKey(search.classId, search.sectionId)] ?? []).some(
      (s) => s.id === search.subjectId,
    )
  ) {
    return {
      values: { ...values, subject: "" },
      search: null,
      errors: { subject: M.selectSubject },
    };
  }
  return { values, search, errors };
}

/** The URL of a search, as the Filtering card's Search opens it. */
export function searchQuery(kind: AttendanceKind, search: AttendanceSearch) {
  const query = new URLSearchParams();
  query.set(SEARCH_PARAM.class, String(search.classId));
  query.set(SEARCH_PARAM.section, String(search.sectionId));
  if (kind === "daily" && search.departmentId !== null) {
    query.set(SEARCH_PARAM.department, String(search.departmentId));
  }
  if (kind === "subject" && search.subjectId !== null) {
    query.set(SEARCH_PARAM.subject, String(search.subjectId));
  }
  query.set(SEARCH_PARAM.date, search.date);
  return query.toString();
}

// ---------------------------------------------------------------------------
// The entry grid: Holiday (daily) and one row per listed student. Leave
// passes here; the save actions accept it only for a student on approved
// leave that day (BR-T5).

const rowSchema = z.object({
  studentId: recordIdSchema,
  status: z.enum(ROW_STATUSES, { error: M.statusInvalid }),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX_LENGTH, M.noteTooLong)
    .transform((note) => (note === "" ? null : note)),
});

const rowsSchema = z
  .array(rowSchema)
  .max(MAX_ROWS, M.notListed)
  .superRefine((rows, ctx) => {
    const ids = new Set(rows.map((row) => row.studentId));
    if (ids.size !== rows.length) {
      ctx.addIssue({ code: "custom", message: M.notListed });
    }
  });

/** The grid as the form edits it (the search comes from the page). */
export const attendanceEntrySchema = z.object({
  holiday: z.boolean(),
  rows: rowsSchema,
});

export type AttendanceEntryInput = z.input<typeof attendanceEntrySchema>;
export type AttendanceEntryValues = z.output<typeof attendanceEntrySchema>;

/** One row of the grid, as the form starts it. */
export type EntryRowInput = {
  studentId: number;
  status: RowStatus;
  note: string;
};

const savedDate = z.string().refine(isCalendarDate, M.dateInvalid);

/** saveDailyAttendance: the search and the grid. */
export const saveDailySchema = attendanceEntrySchema.extend({
  classId: recordIdSchema,
  sectionId: recordIdSchema,
  departmentId: recordIdSchema.nullable(),
  date: savedDate,
});

/** saveSubjectAttendance: no Holiday and no department (A-38). */
export const saveSubjectSchema = z.object({
  classId: recordIdSchema,
  sectionId: recordIdSchema,
  subjectId: recordIdSchema,
  date: savedDate,
  rows: rowsSchema,
});
