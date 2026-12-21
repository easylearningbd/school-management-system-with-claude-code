// A-60 Due Fees' Filtering card (Due Fees 2.png): Class, Section, Select
// Fees Type, all optional. It lives in the URL (?class=&section=&type=), so
// a refresh or a shared link shows the same report; none means every due
// fee. A class alone means all its sections. Nothing typed is checked, so
// there are no messages: an id the card doesn't offer is dropped.
import { ALL, type ClassChoice, classFilterOf, firstParam } from "../rules";

export const DUE_FEES_PARAM = {
  class: "class",
  section: "section",
  type: "type",
} as const;

/** The card's values: select values, "" for none. */
export type DueFeesValues = Record<keyof typeof DUE_FEES_PARAM, string>;

/** What Reset goes back to: no filter. */
export const NO_DUE_FEES_FILTER: DueFeesValues = {
  class: "",
  section: "",
  type: "",
};

/** The report's filters, null for "all". */
export type DueFeesSearch = {
  classId: number | null;
  sectionId: number | null;
  typeId: number | null;
};

export type DueFeesChoices = {
  classes: readonly ClassChoice[];
  /** Fees types with a fees master in the working session. */
  types: readonly { id: number; label: string }[];
};

export type ParsedDueFeesSearch = {
  /** What the Filtering card shows: the filters applied. */
  values: DueFeesValues;
  search: DueFeesSearch;
  /** The meta line's Class and Fees Type. */
  meta: { classSection: string; feesType: string };
};

/** The page's filters, from its URL. */
export function parseDueFeesSearch(
  params: Record<string, string | string[] | undefined>,
  choices: DueFeesChoices,
): ParsedDueFeesSearch {
  const classFilter = classFilterOf(
    firstParam(params[DUE_FEES_PARAM.class]),
    firstParam(params[DUE_FEES_PARAM.section]),
    choices.classes,
  );
  const typeParam = firstParam(params[DUE_FEES_PARAM.type]);
  const type = choices.types.find((choice) => String(choice.id) === typeParam);
  const search: DueFeesSearch = {
    classId: classFilter.classId,
    sectionId: classFilter.sectionId,
    typeId: type ? type.id : null,
  };
  return {
    values: {
      class: search.classId === null ? "" : String(search.classId),
      section: search.sectionId === null ? "" : String(search.sectionId),
      type: search.typeId === null ? "" : String(search.typeId),
    },
    search,
    meta: { classSection: classFilter.text, feesType: type?.label ?? ALL },
  };
}

/** The URL of a search: only the filters chosen (a section with its class). */
export function dueFeesQuery(values: DueFeesValues): string {
  const query = new URLSearchParams();
  if (values.class !== "") {
    query.set(DUE_FEES_PARAM.class, values.class);
    if (values.section !== "") {
      query.set(DUE_FEES_PARAM.section, values.section);
    }
  }
  if (values.type !== "") query.set(DUE_FEES_PARAM.type, values.type);
  return query.toString();
}
