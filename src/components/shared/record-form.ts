import { useRef, type FormEvent, type FormEventHandler } from "react";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { FieldErrors } from "@/lib/action-result";

/**
 * A form submit handler that lets one save run at a time. Enter in a text
 * field submits even while the button is disabled; without this, a second
 * request would start before the first one answers.
 */
export function useSingleSubmit(
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>,
): FormEventHandler<HTMLFormElement> {
  const saving = useRef(false);
  return (event) => {
    if (saving.current) {
      event.preventDefault();
      return;
    }
    saving.current = true;
    void submit(event).finally(() => {
      saving.current = false;
    });
  };
}

/**
 * Shows the server's field messages under their fields and moves focus to
 * the first one. False when none of `fields` has a message.
 */
export function showFieldErrors<T extends FieldValues>(
  fieldErrors: FieldErrors | undefined,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): boolean {
  const first = fields.find((name) => fieldErrors?.[name]);
  if (first === undefined) return false;
  for (const name of fields) {
    const message = fieldErrors?.[name];
    if (message) setError(name, { message }, { shouldFocus: name === first });
  }
  return true;
}
