"use client";

import { Check, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import type { FieldControlProps } from "@/components/shared/form-field";
import { cn } from "@/lib/utils";
import {
  chosenOptions,
  matchingOptions,
  toggleChoice,
  withoutLast,
  type MultiSelectOption,
} from "./multi-select-options";

// A select of several options (Exam Assign Add 2.png: Exam Type, Subjects):
// the chosen ones are chips "First Term Exam ×" inside the field, in the
// order they were chosen. Built on SearchableSelect's look and keyboard: an
// ARIA combobox whose listbox is multi-selectable. Typing filters the list by
// every word typed, the arrows move through it, Enter adds or takes away the
// highlighted option, Backspace in an empty search takes away the last chip,
// Escape closes. Works with react-hook-form through a Controller (value:
// the chosen ids).

export type { MultiSelectOption } from "./multi-select-options";

type MultiSelectProps<Id extends number | string> = FieldControlProps & {
  ref?: Ref<HTMLInputElement>;
  /** The chosen ids, in the order they were chosen. */
  value: readonly Id[];
  onChange: (value: Id[]) => void;
  onBlur?: () => void;
  options: readonly MultiSelectOption<Id>[];
  /** Shown while nothing is chosen, e.g. "Select Subject". */
  placeholder: string;
  /** Shown when nothing matches, e.g. "No subject found". */
  emptyText: string;
  disabled?: boolean;
};

/** The most options the open list shows; typing narrows it. */
const MAX_SHOWN = 50;

export function MultiSelect<Id extends number | string>({
  id,
  invalid,
  "aria-describedby": describedBy,
  "aria-required": ariaRequired,
  ref,
  value,
  onChange,
  onBlur,
  options,
  placeholder,
  emptyText,
  disabled = false,
}: MultiSelectProps<Id>) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const chosen = chosenOptions(options, value);

  const matches = useMemo(
    () => matchingOptions(options, query),
    [options, query],
  );
  const shown = matches.slice(0, MAX_SHOWN);
  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;

  // Keep the highlighted option in view while the arrows move through.
  useEffect(() => {
    if (activeId) {
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeId]);

  function openList(): void {
    if (open || disabled) return;
    setActive(0);
    setOpen(true);
  }

  function close(): void {
    setOpen(false);
    setQuery("");
  }

  function toggle(option: MultiSelectOption<Id>): void {
    onChange(toggleChoice(value, option.id));
    // The whole list again, for the next choice.
    setQuery("");
  }

  function setInput(node: HTMLInputElement | null): void {
    inputRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }

  return (
    <div className="relative w-full">
      {/* The box around the chips and the search: a click anywhere in it
          opens the list, as a select's would. */}
      <div
        onMouseDown={(event) => {
          if (disabled || event.target === inputRef.current) return;
          // Keeps the focus in the search, so its blur doesn't close first.
          event.preventDefault();
          inputRef.current?.focus();
          openList();
        }}
        className={cn(
          "flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-lg border bg-card px-2 py-1.5 text-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary",
          invalid ? "border-danger" : "border-input",
          disabled ? "cursor-not-allowed bg-muted opacity-70" : "cursor-text",
        )}
      >
        {chosen.map((option) => (
          <span
            key={option.id}
            className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted py-0.5 pr-1 pl-2 text-xs font-medium text-foreground"
          >
            <span className="truncate">{option.label}</span>
            <button
              type="button"
              aria-label={`Remove ${option.label}`}
              title={`Remove ${option.label}`}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChange(toggleChoice(value, option.id))}
              className="inline-flex size-4 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed"
            >
              <X aria-hidden="true" strokeWidth={2.25} className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={setInput}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          disabled={disabled}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-required={ariaRequired}
          placeholder={chosen.length === 0 ? placeholder : undefined}
          value={query}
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
              // Toggles the option instead of submitting the form.
              event.preventDefault();
              const option = shown[active];
              if (option) toggle(option);
            } else if (
              event.key === "Backspace" &&
              query === "" &&
              value.length > 0
            ) {
              event.preventDefault();
              onChange(withoutLast(value));
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              close();
            }
          }}
          onBlur={() => {
            close();
            onBlur?.();
          }}
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-multiselectable="true"
        aria-label={placeholder}
        hidden={!open}
        className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card py-1 text-sm shadow-card"
      >
        {shown.map((option, index) => {
          const selected = value.includes(option.id);
          return (
            <li
              key={option.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={selected}
              // Keeps the focus in the search, so its blur doesn't close first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => toggle(option)}
              onMouseMove={() => setActive(index)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-foreground",
                index === active && "bg-accent",
                selected && "font-medium text-primary",
              )}
            >
              <span>{option.label}</span>
              {selected ? (
                <Check
                  aria-hidden="true"
                  strokeWidth={2}
                  className="size-4 flex-none"
                />
              ) : null}
            </li>
          );
        })}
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
