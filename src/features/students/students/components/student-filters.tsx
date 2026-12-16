"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { SearchBox } from "@/components/shared/search-box";
import { Select } from "@/components/ui/select";
import { FILTER_PARAM, SEARCH_MAX_LENGTH } from "../rules";
import type { StudentChoice } from "../schemas";

// The Student List card's filters (Student List 2.png): Select Class, Select
// Section (only the class's sections; disabled until a class is chosen),
// Select Department and Enter Keyword. They live in the URL, so the server
// filters the rows and the pagination and a refresh keep them; a change
// starts again at page 1. An id that isn't one of the choices shows the
// placeholder (the server ignores it too).

type StudentFiltersProps = {
  classes: readonly ClassSectionChoice[];
  departments: readonly StudentChoice[];
};

export function StudentFilters({ classes, departments }: StudentFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const classValue = searchParams.get(FILTER_PARAM.class) ?? "";
  const chosen = classes.find((choice) => String(choice.id) === classValue);
  const sectionValue = chosen
    ? (searchParams.get(FILTER_PARAM.section) ?? "")
    : "";
  const departmentParam = searchParams.get(FILTER_PARAM.department) ?? "";
  const departmentValue = departments.some(
    (choice) => String(choice.id) === departmentParam,
  )
    ? departmentParam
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

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <Select
        aria-label="Filter by class"
        boxClassName="w-full sm:w-44"
        value={chosen ? classValue : ""}
        onChange={(event) =>
          go((query) => {
            set(query, FILTER_PARAM.class, event.target.value);
            // Another class has other sections.
            query.delete(FILTER_PARAM.section);
          })
        }
      >
        <option value="">Select Class</option>
        {classes.map((choice) => (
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
        onChange={(event) =>
          go((query) => set(query, FILTER_PARAM.section, event.target.value))
        }
      >
        <option value="">Select Section</option>
        {(chosen?.sections ?? []).map((section) => (
          <option key={section.id} value={String(section.id)}>
            {section.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by department"
        boxClassName="w-full sm:w-44"
        value={departmentValue}
        onChange={(event) =>
          go((query) => set(query, FILTER_PARAM.department, event.target.value))
        }
      >
        <option value="">Select Department</option>
        {departments.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <div className="w-full sm:ml-auto sm:w-auto">
        <SearchBox label="Search students" maxLength={SEARCH_MAX_LENGTH} />
      </div>
    </div>
  );
}
