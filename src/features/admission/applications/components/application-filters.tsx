"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchBox } from "@/components/shared/search-box";
import { Select } from "@/components/ui/select";
import {
  ADMISSION_FILTER_PARAM,
  ADMISSION_STATUS_LABEL,
  ADMISSION_STATUSES,
  SEARCH_MAX_LENGTH,
} from "../../rules";
import type { ApplicationClassChoice } from "../schemas";

// The Online Admission card's filters: Class, Status and the keyword. They
// live in the URL, so the server filters the rows and the pagination and a
// refresh keep them; a change starts again at page 1. A value that isn't one
// of the choices shows the placeholder (the server ignores it too).

export function ApplicationFilters({
  classes,
}: {
  classes: readonly ApplicationClassChoice[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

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

  const classValue = searchParams.get(ADMISSION_FILTER_PARAM.class) ?? "";
  const statusValue = searchParams.get(ADMISSION_FILTER_PARAM.status) ?? "";

  return (
    // Full width on phones, so the filters go under the card title.
    <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:flex-1">
      <Select
        aria-label="Filter by class"
        boxClassName="w-full sm:w-48"
        value={
          classes.some((choice) => String(choice.id) === classValue)
            ? classValue
            : ""
        }
        onChange={(event) =>
          go(ADMISSION_FILTER_PARAM.class, event.target.value)
        }
      >
        <option value="">All Classes</option>
        {classes.map((choice) => (
          <option key={choice.id} value={String(choice.id)}>
            {choice.label}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Filter by status"
        boxClassName="w-full sm:w-40"
        value={
          ADMISSION_STATUSES.some((status) => status === statusValue)
            ? statusValue
            : ""
        }
        onChange={(event) =>
          go(ADMISSION_FILTER_PARAM.status, event.target.value)
        }
      >
        <option value="">All</option>
        {ADMISSION_STATUSES.map((status) => (
          <option key={status} value={status}>
            {ADMISSION_STATUS_LABEL[status]}
          </option>
        ))}
      </Select>
      <div className="w-full sm:ml-auto sm:w-auto">
        <SearchBox
          label="Search applications"
          placeholder="Name, application no, guardian, phone or email"
          maxLength={SEARCH_MAX_LENGTH}
        />
      </div>
    </div>
  );
}
