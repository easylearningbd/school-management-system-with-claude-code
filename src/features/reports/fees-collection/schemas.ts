// A-61 Fees Collection's Filtering card (Fees Collection 2.png): Class,
// Section (optional; matched on the fee's fees assign) and Date, a From
// and a To (both days included). It lives in the URL
// (?class=&section=&from=&to=), so a refresh or a shared link shows the
// same report; with none, the range is the 1st of this month to today. The
// same schema checks the dates in the browser (react-hook-form) and on the
// server (CLAUDE.md §6).
import * as z from "zod";
import type { FieldErrors } from "@/lib/action-result";
import { type ClassChoice, classFilterOf, firstParam } from "../rules";
import { dateRangeIssues, dateRangeText, defaultRange } from "./rules";

export const COLLECTION_PARAM = {
  class: "class",
  section: "section",
  from: "from",
  to: "to",
} as const;

/** The card's values: select and date text, "" for none. */
export type CollectionValues = Record<keyof typeof COLLECTION_PARAM, string>;

/** What the card starts with, and Reset goes back to. */
export function collectionDefaults(today: string): CollectionValues {
  return { class: "", section: "", ...defaultRange(today) };
}

/** The report to run: null class or section for "all"; checked dates. */
export type CollectionSearch = {
  classId: number | null;
  sectionId: number | null;
  /** "2026-12-01" */
  from: string;
  /** "2026-12-21" */
  to: string;
};

/**
 * The card's schema: the dates checked (dateRangeIssues), the values kept
 * as text. `today` is todayAtSchool() where it runs: the browser checks
 * first, the server again, and keeps only a class and section the card
 * offers.
 */
export function collectionSearchSchema(today: string) {
  return z
    .object({
      class: z.string(),
      section: z.string(),
      from: z.string().trim(),
      to: z.string().trim(),
    })
    .superRefine((values, ctx) => {
      const issues = dateRangeIssues(values.from, values.to, today);
      for (const key of ["from", "to"] as const) {
        const message = issues[key];
        if (message) ctx.addIssue({ code: "custom", path: [key], message });
      }
    });
}

export type ParsedCollectionSearch = {
  /** What the Filtering card shows. */
  values: CollectionValues;
  /** The report to run, or null when the card shows errors. */
  search: CollectionSearch | null;
  errors: FieldErrors;
  /** The meta line's Class and Date. */
  meta: { classSection: string; dates: string };
};

/**
 * The page's report, from its URL. A missing From or To is the default's;
 * a class or section the card doesn't offer is dropped ("All").
 */
export function parseCollectionSearch(
  params: Record<string, string | string[] | undefined>,
  classes: readonly ClassChoice[],
  today: string,
): ParsedCollectionSearch {
  const defaults = collectionDefaults(today);
  const classFilter = classFilterOf(
    firstParam(params[COLLECTION_PARAM.class]),
    firstParam(params[COLLECTION_PARAM.section]),
    classes,
  );
  const values: CollectionValues = {
    class: classFilter.classId === null ? "" : String(classFilter.classId),
    section:
      classFilter.sectionId === null ? "" : String(classFilter.sectionId),
    from: firstParam(params[COLLECTION_PARAM.from]) || defaults.from,
    to: firstParam(params[COLLECTION_PARAM.to]) || defaults.to,
  };
  const parsed = collectionSearchSchema(today).safeParse(values);
  if (!parsed.success) {
    const errors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key !== "" && !(key in errors)) errors[key] = issue.message;
    }
    return {
      values,
      search: null,
      errors,
      meta: { classSection: classFilter.text, dates: "" },
    };
  }
  const search: CollectionSearch = {
    classId: classFilter.classId,
    sectionId: classFilter.sectionId,
    from: parsed.data.from,
    to: parsed.data.to,
  };
  return {
    values,
    search,
    errors: {},
    meta: {
      classSection: classFilter.text,
      dates: dateRangeText(search.from, search.to),
    },
  };
}

/** The URL of a report: the dates, and the class and section chosen. */
export function collectionQuery(values: CollectionValues): string {
  const query = new URLSearchParams();
  if (values.class !== "") {
    query.set(COLLECTION_PARAM.class, values.class);
    if (values.section !== "") {
      query.set(COLLECTION_PARAM.section, values.section);
    }
  }
  query.set(COLLECTION_PARAM.from, values.from.trim());
  query.set(COLLECTION_PARAM.to, values.to.trim());
  return query.toString();
}
