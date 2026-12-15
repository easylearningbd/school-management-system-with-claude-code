"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useState, type Ref } from "react";
import type { FieldControlProps } from "@/components/shared/form-field";
import { cn } from "@/lib/utils";

// A select whose list can be searched (Student Create 2.png, Select
// Guardian): drawn like Select, but typing filters the list by every word
// typed. An ARIA combobox: arrows move through the list, Enter picks, Escape
// closes; leaving the field keeps the choice already made.

export type SearchableOption = { id: number | string; label: string };

type SearchableSelectProps = FieldControlProps & {
  ref?: Ref<HTMLInputElement>;
  name: string;
  /** The chosen option's id as text, "" for none. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: readonly SearchableOption[];
  placeholder: string;
  /** Shown when nothing matches, e.g. "No guardian found". */
  emptyText: string;
};

/** The most options the open list shows; typing narrows it. */
const MAX_SHOWN = 50;

export function SearchableSelect({
  id,
  invalid,
  "aria-describedby": describedBy,
  "aria-required": ariaRequired,
  ref,
  name,
  value,
  onChange,
  onBlur,
  options,
  placeholder,
  emptyText,
}: SearchableSelectProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  // What is typed; null while not searching (the field shows the choice).
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const chosen = options.find((option) => String(option.id) === value);

  const matches = useMemo(() => {
    const words = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((option) => {
      const label = option.label.toLowerCase();
      return words.every((word) => label.includes(word));
    });
  }, [options, query]);
  const shown = matches.slice(0, MAX_SHOWN);
  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;

  // Keep the highlighted option in view while the arrows move through.
  useEffect(() => {
    if (activeId) {
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeId]);

  function openList(): void {
    if (open) return;
    const index = shown.findIndex((option) => String(option.id) === value);
    setActive(Math.max(index, 0));
    setOpen(true);
  }

  function close(): void {
    setOpen(false);
    setQuery(null);
  }

  function pick(option: SearchableOption): void {
    onChange(String(option.id));
    close();
  }

  return (
    <div className="relative w-full">
      <input
        ref={ref}
        id={id}
        name={name}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-required={ariaRequired}
        placeholder={placeholder}
        value={query ?? chosen?.label ?? ""}
        onClick={openList}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) return openList();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((index) =>
              shown.length === 0
                ? 0
                : (index + step + shown.length) % shown.length,
            );
          } else if (event.key === "Enter" && open) {
            // Picks the option instead of submitting the form.
            event.preventDefault();
            const option = shown[active];
            if (option) pick(option);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            close();
          }
        }}
        onBlur={() => {
          close();
          onBlur?.();
        }}
        className={cn(
          "h-10 w-full rounded-lg border bg-card pr-9 pl-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          invalid ? "border-danger" : "border-input",
          // The chosen label reads like a select's value, not like a prompt.
          chosen && query === null ? "cursor-pointer" : null,
        )}
      />
      <ChevronDown
        aria-hidden="true"
        strokeWidth={1.75}
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={placeholder}
        hidden={!open}
        className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card py-1 text-sm shadow-card"
      >
        {shown.map((option, index) => (
          <li
            key={option.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={String(option.id) === value}
            // Keeps the focus in the field, so its blur doesn't close first.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(option)}
            onMouseMove={() => setActive(index)}
            className={cn(
              "cursor-pointer px-3 py-2 text-foreground",
              index === active && "bg-accent",
              String(option.id) === value && "font-medium text-primary",
            )}
          >
            {option.label}
          </li>
        ))}
        {shown.length === 0 ? (
          <li role="presentation" className="px-3 py-2 text-muted-foreground">
            {emptyText}
          </li>
        ) : null}
        {matches.length > shown.length ? (
          <li
            role="presentation"
            className="border-t border-border px-3 py-2 text-xs text-muted-foreground"
          >
            Showing {shown.length} of {matches.length}. Type to narrow the list.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
