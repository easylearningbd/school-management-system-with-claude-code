// The pure parts of MultiSelect (multi-select.tsx): which options match what
// is typed, and how a choice is added or taken away. The value keeps the
// order the options were chosen in, so the chips (and anything a form draws
// from them, such as Exam Assign's subject cards) follow that order.

export type MultiSelectOption<Id extends number | string> = {
  id: Id;
  label: string;
};

/** The options whose label holds every word typed, ignoring case. */
export function matchingOptions<Id extends number | string>(
  options: readonly MultiSelectOption<Id>[],
  query: string,
): MultiSelectOption<Id>[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter((option) => {
    const label = option.label.toLowerCase();
    return words.every((word) => label.includes(word));
  });
}

/** `values` with `id` taken away when it is there, or added at the end. */
export function toggleChoice<Id extends number | string>(
  values: readonly Id[],
  id: Id,
): Id[] {
  return values.includes(id)
    ? values.filter((value) => value !== id)
    : [...values, id];
}

/** `values` without its last choice (Backspace in an empty search). */
export function withoutLast<Id extends number | string>(
  values: readonly Id[],
): Id[] {
  return values.slice(0, -1);
}

/** The chosen options, in the order they were chosen; unknown ids are skipped. */
export function chosenOptions<Id extends number | string>(
  options: readonly MultiSelectOption<Id>[],
  values: readonly Id[],
): MultiSelectOption<Id>[] {
  return values.flatMap((value) => {
    const option = options.find((candidate) => candidate.id === value);
    return option ? [option] : [];
  });
}
