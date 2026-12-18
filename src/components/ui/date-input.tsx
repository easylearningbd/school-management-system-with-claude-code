"use client";

import { CalendarDays } from "lucide-react";
import { useRef, type Ref } from "react";
import { Icon } from "@/components/ui/icon";
import { TextInput, type TextInputProps } from "@/components/ui/text-input";

// A date field as the designs draw it (Exam Routine Add.png): a text box
// with the "Enter Date" placeholder that holds YYYY-MM-DD, and a calendar
// button at its right. A native date input can't show that placeholder or
// that format in every locale, so the button opens the browser's own picker
// on a hidden date input and writes the chosen date into the text box. The
// date can be typed too; the form's schema checks it. No library needed.

// min and max (YYYY-MM-DD) go to the picker: its first and last days, e.g.
// today for a date that can't be in the future. A typed date is checked by
// the form's schema. MonthInput is the same field for a month (YYYY-MM,
// the browser's month picker; min and max as YYYY-MM).
type DateInputProps = Omit<TextInputProps, "type" | "trailing"> & {
  /** The calendar button's name, read out instead of its icon. */
  pickerLabel?: string;
  /** A day (default) or a month (MonthInput). */
  unit?: "date" | "month";
};

/** Hands `node` to a ref of any kind (a register() callback, a useRef). */
function setRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

const PICKER = {
  date: { pattern: /^\d{4}-\d{2}-\d{2}$/, length: 10, label: "Choose a date" },
  month: { pattern: /^\d{4}-\d{2}$/, length: 7, label: "Choose a month" },
} as const;

export function DateInput({
  ref,
  unit = "date",
  pickerLabel = PICKER[unit].label,
  placeholder = "Enter Date",
  disabled,
  min,
  max,
  ...props
}: DateInputProps) {
  const textRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  function openPicker(): void {
    const picker = pickerRef.current;
    if (!picker) return;
    const typed = textRef.current?.value.trim() ?? "";
    picker.value = PICKER[unit].pattern.test(typed) ? typed : "";
    try {
      picker.showPicker();
    } catch {
      // No showPicker (an older browser): the typed date still works.
      textRef.current?.focus();
    }
  }

  /** The picked date into the text box, as if typed: React and the form see it. */
  function choose(value: string): void {
    const text = textRef.current;
    if (!text || !value) return;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setValue?.call(text, value);
    text.dispatchEvent(new Event("input", { bubbles: true }));
    text.focus();
  }

  return (
    <div className="relative">
      <TextInput
        {...props}
        ref={(node) => {
          textRef.current = node;
          setRef(ref, node);
        }}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={PICKER[unit].length}
        placeholder={placeholder}
        disabled={disabled}
        trailing={
          <button
            type="button"
            aria-label={pickerLabel}
            title={pickerLabel}
            disabled={disabled}
            onClick={openPicker}
            className="inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-md text-primary hover:bg-accent disabled:cursor-not-allowed disabled:text-muted-foreground"
          >
            <Icon icon={CalendarDays} size={16} />
          </button>
        }
      />
      {/* The browser's picker opens next to this input, at the box's right
          edge. Hidden from sight and from the tab order, not display:none
          (showPicker needs it rendered). */}
      <input
        ref={pickerRef}
        type={unit}
        min={min}
        max={max}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
        onChange={(event) => choose(event.target.value)}
      />
    </div>
  );
}

/** A month field ("2026-12"): DateInput with the browser's month picker. */
export function MonthInput({
  placeholder = "Select month",
  ...props
}: Omit<DateInputProps, "unit">) {
  return <DateInput {...props} unit="month" placeholder={placeholder} />;
}
