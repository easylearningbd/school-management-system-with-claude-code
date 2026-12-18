"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/alert";
import { TextInput } from "@/components/ui/text-input";
import { markLabel } from "../../exam-assign/rules";
import type { MarksGrid } from "../queries";
import { MARKS_REGISTER_MESSAGES as M } from "../rules";

// The marks grid of A-24 / T-09 (Marks Register Add 2.png): one row per
// student, "Student - (Admission No)", Total Mark (the assign's full mark),
// Mark Distribution (each part's title and a number input, at most the
// part's mark) and Absent. Ticking Absent clears and disables the row's
// inputs; unticking gives empty ones. The form owns the values (react-hook-
// form); this draws them.

type MarksGridTableProps = {
  grid: MarksGrid;
  /** The form's rows, in the grid's order: their keys. */
  rowKeys: readonly string[];
  markInput: (row: number, part: number) => UseFormRegisterReturn;
  absentInput: (row: number) => UseFormRegisterReturn;
  isAbsent: (row: number) => boolean;
  markError: (row: number, part: number) => string | undefined;
  /** "Fix the marks of 3 students", "Enter marks for at least one student". */
  error?: string;
  /** Saving: every input waits. */
  disabled?: boolean;
};

export function MarksGridTable({
  grid,
  rowKeys,
  markInput,
  absentInput,
  isAbsent,
  markError,
  error,
  disabled = false,
}: MarksGridTableProps) {
  if (grid.rows.length === 0) {
    return (
      <p className="rounded-lg border border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {M.noStudents}
      </p>
    );
  }
  const head = "h-11 px-5 text-left font-medium text-muted-foreground";
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div id="marks-grid-error">
          <Alert tone="danger" title={error} />
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <caption className="sr-only">
            Marks of {grid.subjectName}, {grid.examTypeName}
          </caption>
          <thead className="bg-muted/60">
            <tr className="border-b border-border">
              <th scope="col" className={head}>
                Student - (Admission No)
              </th>
              <th scope="col" className={`${head} border-l border-border`}>
                Total Mark
              </th>
              <th scope="col" className={`${head} border-l border-border`}>
                Mark Distribution
              </th>
              <th
                scope="col"
                className={`${head} w-40 border-l border-border text-center`}
              >
                Absent
              </th>
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((student, row) => {
              const absent = isAbsent(row);
              return (
                <tr
                  key={rowKeys[row] ?? student.studentId}
                  className="border-b border-border last:border-b-0 hover:bg-muted/40"
                >
                  <th
                    scope="row"
                    className="px-5 py-2.5 text-left font-normal text-heading"
                  >
                    {student.label}
                    {student.notInClass ? (
                      <span className="ml-1 text-muted-foreground">
                        {M.notInClass}
                      </span>
                    ) : null}
                  </th>
                  <td className="border-l border-border px-5 py-2.5">
                    {grid.totalMark}
                  </td>
                  <td className="border-l border-border px-5 py-2.5">
                    <div className="flex flex-col gap-2">
                      {grid.parts.map((part, index) => {
                        const message = markError(row, index);
                        const id = `marks-${row}-${index}`;
                        return (
                          <div key={part.id} className="flex flex-col gap-1">
                            <div className="flex items-center gap-4">
                              <label
                                htmlFor={id}
                                className="w-24 shrink-0 wrap-anywhere"
                              >
                                {part.title}
                              </label>
                              <div className="w-48">
                                <TextInput
                                  id={id}
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={markLabel(part.mark)}
                                  step="0.01"
                                  placeholder="0"
                                  aria-label={`${part.title}, ${student.name}`}
                                  aria-describedby={
                                    message ? `${id}-error` : undefined
                                  }
                                  invalid={Boolean(message)}
                                  disabled={absent || disabled}
                                  {...markInput(row, index)}
                                />
                              </div>
                            </div>
                            {message ? (
                              <p
                                id={`${id}-error`}
                                className="pl-28 text-xs text-danger-text"
                              >
                                {message}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                  <td className="border-l border-border px-5 py-2.5 text-center">
                    <Checkbox
                      className="min-h-0"
                      disabled={disabled}
                      label={
                        <span className="sr-only">Absent, {student.name}</span>
                      }
                      {...absentInput(row)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
