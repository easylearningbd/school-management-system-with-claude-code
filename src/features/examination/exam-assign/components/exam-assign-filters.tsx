"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchBox } from "@/components/shared/search-box";
import { Select } from "@/components/ui/select";
import type { ExamAssignFilterOptions } from "../queries";
import { FILTER_PARAM, SEARCH_MAX_LENGTH } from "../rules";

// The Exam Assign list card's filters (Exam Assign 2.png): Select Class,
// Select Section (only the class's sections; disabled until a class is
// chosen), Select Exam Type, Select Subject and Enter Keyword. They work
// together and live in the URL, so the server filters the rows and the
// pagination and a refresh keep them; a change starts again at page 1. The
// choices are what this session's assigns use; an id that isn't one shows
// the placeholder (the server ignores it too).

export function ExamAssignFilters({
  options,
  searchLabel = "Search exam assigns",
}: {
  options: ExamAssignFilterOptions;
  /** The keyword box's name for screen readers (Marks Register reuses these filters). */
  searchLabel?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const known = (list: readonly { id: number }[], name: string): string => {
    const value = searchParams.get(name) ?? "";
    return list.some((choice) => String(choice.id) === value) ? value : "";
  };
  const classValue = known(options.classes, FILTER_PARAM.class);
  const chosen = options.classes.find(
    (choice) => String(choice.id) === classValue,
  );
  const sectionValue = chosen
    ? known(chosen.sections, FILTER_PARAM.section)
    : "";

  function go(change: (query: URLSearchParams) => void): void {
    const query = new URLSearchParams(searchParams);
    change(query);
    query.delete("page");
    const queryString = query.toString();
    // replace, not push: Back leaves the list instead of undoing filters.
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
      scroll: false,
    });
  }

  function set(query: URLSearchParams, name: string, value: string): void {
    if (value) query.set(name, value);
    else query.delete(name);
  }

  const choose = (name: string) => (value: string) =>
    go((query) => set(query, name, value));

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <Select
        aria-label="Filter by class"
        boxClassName="w-full sm:w-44"
        value={classValue}
        onChange={(event) =>
          go((query) => {
            set(query, FILTER_PARAM.class, event.target.value);
            // Another class has other sections.
            query.delete(FILTER_PARAM.section);
          })
        }
      >
        <option value="">Select Class</option>
        {options.classes.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by section"
        boxClassName="w-full sm:w-44"
        disabled={!chosen}
        value={sectionValue}
        onChange={(event) => choose(FILTER_PARAM.section)(event.target.value)}
      >
        <option value="">Select Section</option>
        {(chosen?.sections ?? []).map((section) => (
          <option key={section.id} value={String(section.id)}>
            {section.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by exam type"
        boxClassName="w-full sm:w-44"
        value={known(options.examTypes, FILTER_PARAM.type)}
        onChange={(event) => choose(FILTER_PARAM.type)(event.target.value)}
      >
        <option value="">Select Exam Type</option>
        {options.examTypes.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by subject"
        boxClassName="w-full sm:w-44"
        value={known(options.subjects, FILTER_PARAM.subject)}
        onChange={(event) => choose(FILTER_PARAM.subject)(event.target.value)}
      >
        <option value="">Select Subject</option>
        {options.subjects.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <div className="w-full sm:ml-auto sm:w-auto">
        <SearchBox label={searchLabel} maxLength={SEARCH_MAX_LENGTH} />
      </div>
    </div>
  );
}
