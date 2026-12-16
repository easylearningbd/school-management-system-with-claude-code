"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchBox } from "@/components/shared/search-box";
import { Select } from "@/components/ui/select";
import {
  FILTER_PARAM,
  ROLE_FILTER_VALUE,
  SEARCH_MAX_LENGTH,
  STAFF_ROLE_LABEL,
} from "../rules";
import type { StaffChoice, StaffFormOptions } from "../schemas";

// The Staff card's filters (Staff 2.png): Select Role, Select Department,
// Select Designation and the "Name Or Email Or Phone" search. They live in
// the URL, so the server filters the rows and the pagination and a refresh
// keep them; a change starts again at page 1. A value that isn't one of the
// choices shows the placeholder (the server ignores it too).

type StaffFiltersProps = { options: StaffFormOptions };

export function StaffFilters({ options }: StaffFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function chosen(name: string, choices: readonly StaffChoice[]): string {
    const value = searchParams.get(name) ?? "";
    return choices.some((choice) => String(choice.id) === value) ? value : "";
  }

  function go(name: string, value: string): void {
    const query = new URLSearchParams(searchParams);
    if (value) query.set(name, value);
    else query.delete(name);
    query.delete("page");
    const queryString = query.toString();
    // replace, not push: Back leaves the list instead of undoing filters.
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
      scroll: false,
    });
  }

  const role =
    searchParams.get(FILTER_PARAM.role) === ROLE_FILTER_VALUE
      ? ROLE_FILTER_VALUE
      : "";

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
      <Select
        aria-label="Filter by role"
        boxClassName="w-full sm:w-52"
        value={role}
        onChange={(event) => go(FILTER_PARAM.role, event.target.value)}
      >
        <option value="">Select Role</option>
        <option value={ROLE_FILTER_VALUE}>{STAFF_ROLE_LABEL.TEACHER}</option>
      </Select>
      <Select
        aria-label="Filter by department"
        boxClassName="w-full sm:w-52"
        value={chosen(FILTER_PARAM.department, options.departments)}
        onChange={(event) => go(FILTER_PARAM.department, event.target.value)}
      >
        <option value="">Select Department</option>
        {options.departments.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by designation"
        boxClassName="w-full sm:w-52"
        value={chosen(FILTER_PARAM.designation, options.designations)}
        onChange={(event) => go(FILTER_PARAM.designation, event.target.value)}
      >
        <option value="">Select Designation</option>
        {options.designations.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <div className="w-full sm:ml-auto sm:w-auto">
        <SearchBox
          label="Search staff"
          placeholder="Name Or Email Or Phone"
          maxLength={SEARCH_MAX_LENGTH}
        />
      </div>
    </div>
  );
}
