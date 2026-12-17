// The Class Routine calendar's pure pieces (T-04, A-14): its URL state, the
// cells, the legend and the subject colours. Plain data, so the server page
// and the client grid share them, and the tests need no browser.
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { parseRecordId } from "@/lib/record";
import { weekFromParam, WEEKDAYS, type WeekdayValue } from "./rules";

/** The calendar's query parameters (?class=&section=&shift=&week=). */
export const ROUTINE_PARAM = {
  class: "class",
  section: "section",
  shift: "shift",
  week: "week",
} as const;

export type RoutineFilters = {
  classId: number | null;
  /** Only a section linked to the class in Class Setup (BR-A1). */
  sectionId: number | null;
  /** Only an active shift. */
  shiftId: number | null;
  /** The Saturday of the week shown, "YYYY-MM-DD". */
  week: string;
};

type ParamValue = string | string[] | undefined;

function idParam(value: ParamValue): number | null {
  return typeof value === "string" ? parseRecordId(value) : null;
}

/**
 * The filters a URL asks for, as far as they are real choices: an unknown
 * class, a section the class doesn't have or an inactive shift is ignored,
 * and any date stands for its week (`today` is the school's date).
 */
export function parseRoutineFilters(
  params: Record<string, ParamValue>,
  classes: readonly ClassSectionChoice[],
  shiftIds: readonly number[],
  today: string,
): RoutineFilters {
  const classId = idParam(params[ROUTINE_PARAM.class]);
  const chosen = classes.find((choice) => choice.id === classId);
  const sectionId = idParam(params[ROUTINE_PARAM.section]);
  const shiftId = idParam(params[ROUTINE_PARAM.shift]);
  return {
    classId: chosen ? chosen.id : null,
    sectionId:
      chosen && chosen.sections.some((section) => section.id === sectionId)
        ? sectionId
        : null,
    shiftId: shiftId !== null && shiftIds.includes(shiftId) ? shiftId : null,
    week: weekFromParam(params[ROUTINE_PARAM.week], today),
  };
}

/**
 * A routine page's address with the filters that are set: the calendar
 * (with `week`) or the Add page (without).
 */
export function routineHref(
  path: string,
  filters: Partial<RoutineFilters>,
): string {
  const query = new URLSearchParams();
  if (filters.classId) query.set(ROUTINE_PARAM.class, String(filters.classId));
  if (filters.sectionId) {
    query.set(ROUTINE_PARAM.section, String(filters.sectionId));
  }
  if (filters.shiftId) query.set(ROUTINE_PARAM.shift, String(filters.shiftId));
  if (filters.week) query.set(ROUTINE_PARAM.week, filters.week);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** A cell of the grid: a day and a time slot. */
export function cellKey(day: WeekdayValue, timeScheduleId: number): string {
  return `${day}:${timeScheduleId}`;
}

/** The day and slot of a cellKey; null for anything else. */
export function parseCellKey(
  key: string,
): { day: WeekdayValue; timeScheduleId: number } | null {
  const [day, slot] = key.split(":");
  const weekday = WEEKDAYS.find((value) => value === day);
  const timeScheduleId = slot === undefined ? null : parseRecordId(slot);
  return weekday && timeScheduleId !== null
    ? { day: weekday, timeScheduleId }
    : null;
}

type Placed = { day: WeekdayValue; timeScheduleId: number };

/** The periods by cell: one per cell (BR-R1). */
export function periodsByCell<T extends Placed>(
  periods: readonly T[],
): Map<string, T> {
  return new Map(
    periods.map((period) => [
      cellKey(period.day, period.timeScheduleId),
      period,
    ]),
  );
}

/**
 * The subjects the legend lists: each once, in the order the grid shows
 * them (Saturday first, then by slot).
 */
export function legendSubjects<
  T extends Placed & { subjectId: number; subjectName: string },
>(
  periods: readonly T[],
  slotIds: readonly number[],
): { id: number; name: string }[] {
  const cells = periodsByCell(periods);
  const seen = new Map<number, string>();
  for (const day of WEEKDAYS) {
    for (const slotId of slotIds) {
      const period = cells.get(cellKey(day, slotId));
      if (period && !seen.has(period.subjectId)) {
        seen.set(period.subjectId, period.subjectName);
      }
    }
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

/**
 * Pastel cards with a stronger dot, one per subject, the same on every page
 * and visit (keyed by the subject's id). Literal classes, so Tailwind keeps
 * them. The subject's name is always written too: colour is never the only
 * sign (PRD §8.3).
 */
export const SUBJECT_COLORS = [
  {
    card: "border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/50",
    dot: "bg-sky-500",
  },
  {
    card: "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/50",
    dot: "bg-emerald-500",
  },
  {
    card: "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/50",
    dot: "bg-amber-500",
  },
  {
    card: "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/50",
    dot: "bg-rose-500",
  },
  {
    card: "border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/50",
    dot: "bg-violet-500",
  },
  {
    card: "border-teal-200 bg-teal-50 dark:border-teal-900 dark:bg-teal-950/50",
    dot: "bg-teal-500",
  },
  {
    card: "border-lime-200 bg-lime-50 dark:border-lime-900 dark:bg-lime-950/50",
    dot: "bg-lime-600",
  },
  {
    card: "border-fuchsia-200 bg-fuchsia-50 dark:border-fuchsia-900 dark:bg-fuchsia-950/50",
    dot: "bg-fuchsia-500",
  },
] as const;

export type SubjectColor = (typeof SUBJECT_COLORS)[number];

export function subjectColor(subjectId: number): SubjectColor {
  // Ids are positive, so the index is always in range.
  return SUBJECT_COLORS[subjectId % SUBJECT_COLORS.length] ?? SUBJECT_COLORS[0];
}
