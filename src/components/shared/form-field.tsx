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
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-heading">
          {label}
          {required ? (
            <span aria-hidden="true" className="ml-0.5 text-danger-text">
              *
            </span>
          ) : null}
        </label>
        {labelAction}
      </div>
      {children({
        id,
        invalid: invalid || Boolean(error),
        "aria-describedby": describedBy,
        "aria-required": required ? true : undefined,
      })}
      {error ? (
        <p
          id={errorId}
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
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
