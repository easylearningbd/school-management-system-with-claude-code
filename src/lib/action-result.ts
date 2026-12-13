// What every server action returns (CLAUDE.md §6): never a stack trace or SQL.
import type * as z from "zod";

/** One message per field, keyed by the form's field name. */
export type FieldErrors = Partial<Record<string, string>>;

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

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
