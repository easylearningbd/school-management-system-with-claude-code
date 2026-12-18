// What every server action returns (CLAUDE.md §6): never a stack trace or SQL.
import type * as z from "zod";

/** One message per field, keyed by the form's field name. */
export type FieldErrors = Partial<Record<string, string>>;

/** Why an action failed, when the form has to react to it. */
export type ActionErrorCode =
  /** The record was deleted meanwhile (in another tab, by another admin). */
  | "NOT_FOUND"
  /** Other records use it, so it can't be deleted (BR-G3). */
  | "IN_USE"
  /** Some of what would be saved exists already, so nothing was saved. */
  | "DUPLICATE"
  /** The record exists already (existingId): open it instead. */
  | "EXISTS"
  /** It changed since the form loaded it: reload before saving. */
  | "STALE";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | {
      ok: false;
      error: string;
      fieldErrors?: FieldErrors;
      code?: ActionErrorCode;
      /** With code EXISTS: the record that exists already. */
      existingId?: number;
    };

/** The first message of each field, as the form shows it. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in fieldErrors)) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

/**
 * The first message of each field by its whole path ("answers.2.text"), for
 * forms with nested fields.
 */
export function fieldErrorsByPath(error: z.ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".");
    if (key !== "" && !(key in fieldErrors)) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}
