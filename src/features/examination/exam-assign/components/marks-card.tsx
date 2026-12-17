"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, type RefObject } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Button, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextInput } from "@/components/ui/text-input";
import { EXAM_ASSIGN_MESSAGES as M, MAX_PARTS } from "../rules";

// One subject's mark distribution (Exam Assign Add 2.png): the subject's
// name with a + on the right, then rows of Title + Marks with a trash, and
// the live "Total Mark". Shared by the Add page (one card per subject) and
// the Edit page (its one card); each form owns the rows (useFieldArray).

type MarksCardProps = {
  /** Prefixes the inputs' ids: "subjects-0", "edit". */
  idPrefix: string;
  subjectName: string;
  rows: readonly { id: string }[];
  titleInput: (index: number) => UseFormRegisterReturn;
  markInput: (index: number) => UseFormRegisterReturn;
  rowErrors: (index: number) => { title?: string; mark?: string };
  /** The card's own problem: no rows, the total, the subject itself. */
  error?: string;
  /** "100" or "33.50". */
  total: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  /** The +, to keep the focus near when a row's trash goes. */
  addRef: RefObject<HTMLButtonElement | null>;
};

export function MarksCard({
  idPrefix,
  subjectName,
  rows,
  titleInput,
  markInput,
  rowErrors,
  error,
  total,
  onAdd,
  onRemove,
  addRef,
}: MarksCardProps) {
  const headingId = useId();
  const errorId = `${idPrefix}-card-error`;
  return (
    <section
      aria-labelledby={headingId}
      aria-describedby={error ? errorId : undefined}
      className="flex min-w-0 flex-col rounded-xl border border-border bg-card"
    >
      <header className="flex items-center justify-between gap-4 border-b border-border px-4 py-3">
        <h3 id={headingId} className="text-base font-semibold text-heading">
          {subjectName}
        </h3>
        <Button
          ref={addRef}
          type="button"
          aria-label={`Add a mark row to ${subjectName}`}
          title="Add a mark row"
          disabled={rows.length >= MAX_PARTS}
          icon={<Icon icon={Plus} size={16} />}
          className="w-10 px-0"
          onClick={onAdd}
        />
      </header>
      <div className="flex flex-col gap-4 p-4">
        {error ? (
          <p id={errorId} role="alert" className="text-xs text-danger-text">
            {error}
          </p>
        ) : null}
        <ul className="flex flex-col gap-4">
          {rows.map((row, index) => {
            const id = (name: string) => `${idPrefix}-parts-${index}-${name}`;
            const problems = rowErrors(index);
            const rowName = `${subjectName}, row ${index + 1}`;
            return (
              <li
                key={row.id}
                className="grid grid-cols-[1fr_1fr_auto] items-start gap-3"
              >
                <FormField
                  id={id("title")}
                  label="Title"
                  required
                  error={problems.title}
                >
                  {(field) => (
                    <TextInput
                      {...field}
                      {...titleInput(index)}
                      aria-label={`Title, ${rowName}`}
                      placeholder="Title"
                      maxLength={60}
                      autoComplete="off"
                    />
                  )}
                </FormField>
                <FormField
                  id={id("mark")}
                  label="Marks"
                  required
                  error={problems.mark}
                >
                  {(field) => (
                    <TextInput
                      {...field}
                      {...markInput(index)}
                      aria-label={`Marks, ${rowName}`}
                      placeholder="Marks"
                      inputMode="decimal"
                      autoComplete="off"
                    />
                  )}
                </FormField>
                <IconButton
                  label={`Remove ${rowName}`}
                  icon={<Icon icon={Trash2} size={16} />}
                  className="mt-7 size-10"
                  onClick={() => {
                    onRemove(index);
                    // The trash is gone with its row: keep the focus nearby.
                    setTimeout(() => addRef.current?.focus());
                  }}
                />
              </li>
            );
          })}
        </ul>
        <p className="text-sm font-semibold text-heading" aria-live="polite">
          {M.totalLabel(total)}
        </p>
      </div>
    </section>
  );
}
