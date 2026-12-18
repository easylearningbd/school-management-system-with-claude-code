// The Daily Attendance Report's Filtering card (Daily Attendance Report
// 2.png): View *, Class *, Section *, Month, Date, Roll Number. It lives in
// the URL (?view=&class=&section=&month=&date=&roll=), so a refresh or a
// shared link shows the same report. Details View reads the Date, Short View
// the Month; the other one is kept but not checked. The same schemas run in
// the browser (react-hook-form) and on the server (CLAUDE.md §6).
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import type { FieldErrors } from "@/lib/action-result";
import {
  ATTENDANCE_MESSAGES as M,
  isFutureDate,
  isMonth,
  monthOf,
} from "../rules";
import { firstParam, requiredId } from "../schemas";
import { isReportView, REPORT_MESSAGES as R, type ReportView } from "./rules";

export const REPORT_PARAM = {
  view: "view",
  class: "class",
  section: "section",
  month: "month",
  date: "date",
  roll: "roll",
} as const;

/** The form's values: select and text values, "" for none. */
export type ReportValues = Record<keyof typeof REPORT_PARAM, string>;

/** A report to run: checked ids, a past or present date and month. */
export type ReportSearch = {
  view: ReportView;
  classId: number;
  sectionId: number;
  /** "2026-12": the Short View's month. */
  month: string;
  /** "2026-12-19": the Details View's date. */
  date: string;
  /** Only this roll's student; null for every student. */
  roll: number | null;
};

/** What the card starts with, and Reset goes back to. */
export function reportDefaults(today: string): ReportValues {
  return {
    view: "details",
    class: "",
    section: "",
    month: monthOf(today),
    date: today,
    roll: "",
  };
}

function monthIssue(month: string, today: string): string | null {
  if (month === "") return M.selectMonth;
  if (!isMonth(month)) return M.monthInvalid;
  return month > monthOf(today) ? M.futureMonth : null;
}

function dateIssue(date: string, today: string): string | null {
  if (date === "") return M.selectDate;
  if (!isCalendarDate(date)) return M.dateInvalid;
  return isFutureDate(date, today) ? M.futureDate : null;
}

/** A field the view reads: refused with its message when it is wrong. */
function checked(issueOf: (value: string) => string | null) {
  return z.string().transform((raw, ctx) => {
    const value = raw.trim();
    const message = issueOf(value);
    if (message) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return value;
  });
}

/** A field the view doesn't read: kept when sound, else its default. */
function kept(issueOf: (value: string) => string | null, fallback: string) {
  return z.string().transform((raw) => {
    const value = raw.trim();
    return issueOf(value) === null ? value : fallback;
  });
}

const ROLL = /^\d{1,4}$/;

const roll = z.string().transform((raw, ctx) => {
  const value = raw.trim();
  if (value === "") return null;
  if (!ROLL.test(value) || Number(value) < 1) {
    ctx.addIssue({ code: "custom", message: R.rollInvalid });
    return z.NEVER;
  }
  return Number(value);
});

/**
 * The card's schema for `view`. `today` is todayAtSchool() where it runs:
 * the browser checks first, the server again.
 */
export function reportSearchSchema(view: ReportView, today: string) {
  const monthCheck = (value: string) => monthIssue(value, today);
  const dateCheck = (value: string) => dateIssue(value, today);
  return z
    .object({
      view: z.string(),
      class: requiredId(M.selectClass),
      section: requiredId(M.selectSection),
      month:
        view === "short"
          ? checked(monthCheck)
          : kept(monthCheck, monthOf(today)),
      date: view === "details" ? checked(dateCheck) : kept(dateCheck, today),
      roll,
    })
    .transform((values): ReportSearch => ({
      view,
      classId: values.class,
      sectionId: values.section,
      month: values.month,
      date: values.date,
      roll: values.roll,
    }));
}

/** The class-sections the card offers (ClassSectionSelect's choices). */
export type ReportChoices = {
  classes: readonly { id: number; sections: readonly { id: number }[] }[];
};

export type ParsedReportSearch = {
  /** What the Filtering card shows. */
  values: ReportValues;
  /** The report to run, or null: none yet, or the card shows errors. */
  search: ReportSearch | null;
  errors: FieldErrors;
};

/**
 * The page's report, from its URL. With no class and no section there is
 * none yet: the card shows its defaults. A class or section the card doesn't
 * offer (an old link, a made-up id) is refused like an empty one.
 */
export function parseReportSearch(
  params: Record<string, string | string[] | undefined>,
  choices: ReportChoices,
  today: string,
): ParsedReportSearch {
  const defaults = reportDefaults(today);
  const view = firstParam(params[REPORT_PARAM.view]);
  const values: ReportValues = {
    view: isReportView(view) ? view : defaults.view,
    class: firstParam(params[REPORT_PARAM.class]),
    section: firstParam(params[REPORT_PARAM.section]),
    month: firstParam(params[REPORT_PARAM.month]) || defaults.month,
    date: firstParam(params[REPORT_PARAM.date]) || defaults.date,
    roll: firstParam(params[REPORT_PARAM.roll]),
  };
  if (values.class === "" && values.section === "") {
    return { values, search: null, errors: {} };
  }

  const parsed = reportSearchSchema(
    values.view === "short" ? "short" : "details",
    today,
  ).safeParse(values);
  if (!parsed.success) {
    const errors: FieldErrors = {};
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
      values: { ...values, class: "", section: "" },
      search: null,
      errors: { class: M.selectClass },
    };
  }
  if (!schoolClass.sections.some((s) => s.id === search.sectionId)) {
    return {
      values: { ...values, section: "" },
      search: null,
      errors: { section: M.selectSection },
    };
  }
  // The field the view doesn't read shows what the report keeps.
  return {
    values: { ...values, month: search.month, date: search.date },
    search,
    errors: {},
  };
}

/** The URL of a report, as the card's Search opens it. */
export function reportQuery(search: ReportSearch): string {
  const query = new URLSearchParams();
  query.set(REPORT_PARAM.view, search.view);
  query.set(REPORT_PARAM.class, String(search.classId));
  query.set(REPORT_PARAM.section, String(search.sectionId));
  query.set(REPORT_PARAM.month, search.month);
  query.set(REPORT_PARAM.date, search.date);
  if (search.roll !== null) query.set(REPORT_PARAM.roll, String(search.roll));
  return query.toString();
}
