// The Homework list's filters (Homework 2.png): Select Class, Select
// Section, Select Subject and Enter Keyword, all in the URL. Pure, so the
// filter bar and the server read them the same way.

export const FILTER_PARAM = {
  class: "class",
  section: "section",
  subject: "subject",
} as const;

export const SEARCH_MAX_LENGTH = 100;
/** More words than this are not searched. */
const SEARCH_MAX_WORDS = 5;

export type HomeworkFilter = {
  classId: number | null;
  /** Only with a class: a section is chosen within the class. */
  sectionId: number | null;
  subjectId: number | null;
  /** The keyword's words; each must match the homework somewhere. */
  words: string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** A positive whole number below 2^31, or null. */
function idOf(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 2_147_483_647 ? id : null;
}

/** The list's filters, from its URL; anything odd is ignored. */
export function parseHomeworkFilter(params: {
  [key: string]: string | string[] | undefined;
}): HomeworkFilter {
  const classId = idOf(first(params[FILTER_PARAM.class]));
  return {
    classId,
    sectionId:
      classId === null ? null : idOf(first(params[FILTER_PARAM.section])),
    subjectId: idOf(first(params[FILTER_PARAM.subject])),
    words: first(params.q)
      .trim()
      .slice(0, SEARCH_MAX_LENGTH)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, SEARCH_MAX_WORDS),
  };
}

/** The filters' choices: what this session's homework uses. */
export type HomeworkFilterChoices = {
  classes: readonly { id: number; sections: readonly { id: number }[] }[];
  subjects: readonly { id: number }[];
};

/**
 * The filter without an id its select doesn't offer (an old link, a
 * made-up id): it is ignored, as text is, so the selects always show what
 * the rows are filtered by.
 */
export function withKnownChoices(
  filter: HomeworkFilter,
  choices: HomeworkFilterChoices,
): HomeworkFilter {
  const has = (list: readonly { id: number }[], id: number | null) =>
    id !== null && list.some((item) => item.id === id) ? id : null;
  const schoolClass = choices.classes.find((c) => c.id === filter.classId);
  return {
    ...filter,
    classId: schoolClass ? schoolClass.id : null,
    sectionId: schoolClass ? has(schoolClass.sections, filter.sectionId) : null,
    subjectId: has(choices.subjects, filter.subjectId),
  };
}
