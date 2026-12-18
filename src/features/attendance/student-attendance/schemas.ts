// S-10 Attendance's Filtering card (Student Dashboard/Attendance 2.png):
// View ("Select an item": Short View / Details View), Month, Date. It lives
// in the URL (?view=&month=&date=); nothing in it names a student, whose
// records come from the session's user only (CLAUDE.md §6). Short View
// reads the Month; Details View the Month, or the Date when one is given.
// The same schema runs in the browser and on the server.
import * as z from "zod";
import { isCalendarDate } from "@/features/routines/class-routine/rules";
import type { FieldErrors } from "@/lib/action-result";
import {
  ATTENDANCE_MESSAGES as M,
  isFutureDate,
  isMonth,
  monthOf,
} from "../rules";
import { firstParam } from "../schemas";
import {
  isReportView,
  REPORT_MESSAGES as R,
  type ReportView,
} from "../report/rules";

export const STUDENT_PARAM = {
  view: "view",
  month: "month",
  date: "date",
} as const;

/** The form's values, "" for none. */
export type StudentValues = Record<keyof typeof STUDENT_PARAM, string>;

export type StudentSearch = {
  view: ReportView;
  /** "2026-12" */
  month: string;
  /** Details View: only this day; null for the whole month. */
  date: string | null;
};

/** What the card starts with: Short View, this month, no date. */
export function studentDefaults(today: string): StudentValues {
  return { view: "short", month: monthOf(today), date: "" };
}

/**
 * The card's schema. `today` is todayAtSchool() where it runs. The Date is
 * checked in Details View only; in Short View it is set aside.
 */
export function studentSearchSchema(today: string) {
  return z
    .object({
      view: z.string().transform((view, ctx) => {
        if (isReportView(view)) return view;
        ctx.addIssue({ code: "custom", message: R.selectView });
        return z.NEVER;
      }),
      month: z.string().transform((raw, ctx) => {
        const month = raw.trim();
        const message =
          month === ""
            ? M.selectMonth
            : !isMonth(month)
              ? M.monthInvalid
              : month > monthOf(today)
                ? M.futureMonth
                : null;
        if (message) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        return month;
      }),
      date: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.view !== "details") return;
      const date = values.date.trim();
      if (date === "") return;
      const message = !isCalendarDate(date)
        ? M.dateInvalid
        : isFutureDate(date, today)
          ? M.futureDate
          : null;
      if (message) ctx.addIssue({ code: "custom", path: ["date"], message });
    })
    .transform((values): StudentSearch => ({
      view: values.view,
      month: values.month,
      date:
        values.view === "details" && values.date.trim() !== ""
          ? values.date.trim()
          : null,
    }));
}

export type ParsedStudentSearch = {
  values: StudentValues;
  /** null: the card shows errors. */
  search: StudentSearch | null;
  errors: FieldErrors;
};

/**
 * The page's search from its URL: the defaults where a value is missing (or
 * an unknown view), and the card's own messages for a bad month or date.
 * Any other parameter (a student id…) is ignored.
 */
export function parseStudentSearch(
  params: Record<string, string | string[] | undefined>,
  today: string,
): ParsedStudentSearch {
  const defaults = studentDefaults(today);
  const view = firstParam(params[STUDENT_PARAM.view]);
  const values: StudentValues = {
    view: isReportView(view) ? view : defaults.view,
    month: firstParam(params[STUDENT_PARAM.month]) || defaults.month,
    date: firstParam(params[STUDENT_PARAM.date]),
  };
  const parsed = studentSearchSchema(today).safeParse(values);
  if (!parsed.success) {
    const errors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "");
      if (field !== "" && !(field in errors)) errors[field] = issue.message;
    }
    return { values, search: null, errors };
  }
  return { values, search: parsed.data, errors: {} };
}

/** The URL of a search, as the card's Search opens it. */
export function studentQuery(search: StudentSearch): string {
  const query = new URLSearchParams();
  query.set(STUDENT_PARAM.view, search.view);
  query.set(STUDENT_PARAM.month, search.month);
  if (search.date) query.set(STUDENT_PARAM.date, search.date);
  return query.toString();
}
