"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { Button, IconButton, IconLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { ROUTINE_PARAM, type RoutineFilters as Filters } from "../calendar";
import { addWeeks, weekRangeLabel } from "../rules";

// The calendar's filters (T-04): Class → Section (only the class's Class
// Setup sections), Shift, View, and the week: previous and next arrows, the
// range ("Dec 12 2026 – Dec 18 2026") and a date picker. They live in the
// URL (?class=&section=&shift=&week=), so a refresh or a shared link shows
// the same routine; the server ignores any value that isn't a choice.

type RoutineFiltersProps = {
  classes: readonly ClassSectionChoice[];
  shifts: readonly { id: number; label: string }[];
  filters: Filters;
};

export function RoutineFilters({
  classes,
  shifts,
  filters,
}: RoutineFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const chosen = classes.find((choice) => choice.id === filters.classId);

  function hrefWith(change: (query: URLSearchParams) => void): string {
    const query = new URLSearchParams(searchParams);
    change(query);
    const text = query.toString();
    return text ? `${pathname}?${text}` : pathname;
  }

  function go(change: (query: URLSearchParams) => void): void {
    // replace, not push: Back leaves the calendar instead of undoing filters.
    router.replace(hrefWith(change), { scroll: false });
  }

  function set(query: URLSearchParams, name: string, value: string): void {
    if (value) query.set(name, value);
    else query.delete(name);
  }

  const weekHref = (weeks: number) =>
    hrefWith((query) =>
      query.set(ROUTINE_PARAM.week, addWeeks(filters.week, weeks)),
    );

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-4">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <Select
          aria-label="Class"
          boxClassName="w-full sm:w-44"
          value={chosen ? String(chosen.id) : ""}
          onChange={(event) =>
            go((query) => {
              set(query, ROUTINE_PARAM.class, event.target.value);
              // Another class has other sections.
              query.delete(ROUTINE_PARAM.section);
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
          aria-label="Section"
          boxClassName="w-full sm:w-40"
          disabled={!chosen}
          value={filters.sectionId === null ? "" : String(filters.sectionId)}
          onChange={(event) =>
            go((query) => set(query, ROUTINE_PARAM.section, event.target.value))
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
          aria-label="Shift"
          boxClassName="w-full sm:w-40"
          value={filters.shiftId === null ? "" : String(filters.shiftId)}
          onChange={(event) =>
            go((query) => set(query, ROUTINE_PARAM.shift, event.target.value))
          }
        >
          <option value="">Select Shift</option>
          {shifts.map((shift) => (
            <option key={shift.id} value={String(shift.id)}>
              {shift.label}
            </option>
          ))}
        </Select>
        {/* The only view so far (T-04). */}
        <Select
          aria-label="View"
          boxClassName="w-full sm:w-32"
          defaultValue="weekly"
        >
          <option value="weekly">Weekly</option>
        </Select>
      </div>
      <div className="flex items-center gap-2">
        <IconLink
          href={weekHref(-1)}
          replace
          scroll={false}
          label="Previous week"
          icon={<Icon icon={ChevronLeft} size={16} />}
        />
        <p
          aria-live="polite"
          className="min-w-[13.5rem] text-center text-sm font-medium text-heading tabular-nums"
        >
          {weekRangeLabel(filters.week)}
        </p>
        <IconLink
          href={weekHref(1)}
          replace
          scroll={false}
          label="Next week"
          icon={<Icon icon={ChevronRight} size={16} />}
        />
        <WeekPicker
          week={filters.week}
          onPick={(date) => go((query) => query.set(ROUTINE_PARAM.week, date))}
        />
      </div>
    </div>
  );
}

/**
 * The calendar button: a date field under it; any date opens its week. A
 * date picked in the browser's calendar opens at once; a typed one waits
 * for Enter or Go, so typing the year digit by digit doesn't jump about.
 */
function WeekPicker({
  week,
  onPick,
}: {
  week: string;
  onPick: (date: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const typing = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (!open || !input) return;
    typing.current = false;
    input.focus();
    try {
      // Opens the browser's calendar at once where it can.
      input.showPicker();
    } catch {
      // Not allowed or not supported: the focused field still works.
    }
  }, [open]);

  function pick(): void {
    const value = inputRef.current?.value;
    if (!value) return;
    onPick(value);
    setOpen(false);
  }

  return (
    <div
      className="relative"
      // Close when focus leaves the button and its popover.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <IconButton
        label="Choose a week"
        aria-expanded={open}
        icon={<Icon icon={CalendarDays} size={16} />}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <form
          className="absolute top-10 right-0 z-30 flex items-end gap-2 rounded-lg border border-border bg-popover p-3 shadow-lg"
          onSubmit={(event) => {
            event.preventDefault();
            pick();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-heading">
            Go to date
            <input
              ref={inputRef}
              type="date"
              defaultValue={week}
              className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground"
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== "Tab") {
                  typing.current = true;
                }
              }}
              onChange={() => {
                if (!typing.current) pick();
              }}
            />
          </label>
          <Button type="submit" size="md" variant="outline">
            Go
          </Button>
        </form>
      ) : null}
    </div>
  );
}
