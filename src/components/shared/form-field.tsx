import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** Attributes FormField hands to its control so label, hint and error stay linked. */
export type FieldControlProps = {
  id: string;
  invalid: boolean;
  "aria-describedby"?: string;
  "aria-required"?: true;
};

type FormFieldProps = {
  id: string;
  label: string;
  required?: boolean;
  /** Shown under the control; replaces the hint while present. */
  error?: string;
  hint?: string;
  /** Extra mark-up at the right of the label row, e.g. "Forgot password?". */
  labelAction?: ReactNode;
  /** Also mark the control invalid without a message of its own. */
  invalid?: boolean;
  children: (control: FieldControlProps) => ReactNode;
};

// A labelled form field: label with the required star, the control, then the
// error (icon + words in danger text) or a muted hint.
export function FormField({
  id,
  label,
  required = false,
  error,
  hint,
  labelAction,
  invalid = false,
  children,
}: FormFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-heading">
          {label}
          {required ? <RequiredMark /> : null}
        </label>
        {labelAction}
      </div>
      {children({
        id,
        invalid: invalid || Boolean(error),
        "aria-describedby": describedBy,
        "aria-required": required ? true : undefined,
      })}
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

/** The required star after a label, as the designs draw it. */
function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-danger-text">
      *
    </span>
  );
}

/** The error (icon + words in danger text) or else the muted hint. */
export function FieldMessage({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string;
  hint?: string;
}) {
  if (error) {
    return (
      <p
        id={`${id}-error`}
        role="alert"
        className="flex items-start gap-1 text-xs text-danger-text"
      >
        <CircleAlert
          className="mt-px size-3.5 flex-none"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={`${id}-hint`} className="text-xs text-muted-foreground">
      {hint}
    </p>
  ) : null;
}

type FormFieldsetProps = {
  /** Names the error and hint lines: `${id}-error`, `${id}-hint`. */
  id: string;
  legend: string;
  required?: boolean;
  error?: string;
  hint?: string;
  /** The choices, e.g. one Checkbox per section. */
  children: ReactNode;
  /** Side by side (Class Setup), or one under another (an answer's options). */
  layout?: "row" | "column";
};

/**
 * A labelled group of choices (Class Setup's Section checkboxes): the legend
 * with the required star, the choices side by side, then the error or hint.
 */
export function FormFieldset({
  id,
  legend,
  required = false,
  error,
  hint,
  children,
  layout = "row",
}: FormFieldsetProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <fieldset
      aria-describedby={describedBy}
      className="flex min-w-0 flex-col gap-1"
    >
      <legend className="mb-1 text-sm font-medium text-heading">
        {legend}
        {required ? <RequiredMark /> : null}
      </legend>
      <div
        className={
          layout === "row"
            ? "flex flex-wrap items-center gap-x-6"
            : "flex flex-col gap-1"
        }
      >
        {children}
      </div>
      <FieldMessage id={id} error={error} hint={hint} />
    </fieldset>
  );
}
