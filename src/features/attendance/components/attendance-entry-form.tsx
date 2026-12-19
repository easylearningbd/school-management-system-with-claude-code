"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useId, useState } from "react";
import { useForm, useWatch, type Path } from "react-hook-form";
import { Card, CardHeader } from "@/components/shared/card";
import { EmptyState } from "@/components/shared/empty-state";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Radio } from "@/components/ui/radio";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { formatCalendarDate, fromIsoDate } from "@/lib/format";
import type { AttendanceKind } from "../entities";
import type { AttendanceSheet } from "../queries";
import {
  ATTENDANCE_MESSAGES as M,
  ENTRY_STATUSES,
  offersLeave,
  ROW_STATUSES,
  STATUS_INFO,
} from "../rules";
import {
  type AttendanceEntryInput,
  type AttendanceEntryValues,
  attendanceEntrySchema,
  type AttendanceSearch,
  NOTE_MAX_LENGTH,
} from "../schemas";

// The "Attendance" card of the entry pages (Daily Attendance 2.png; OQ-21):
// Holiday (daily only), then one row per listed student with Present ·
// Late · Absent · Half Day and an optional note, then Submit. A student on
// approved leave that day is marked "On Leave" and has a fifth radio,
// Leave (BR-T5). Rows start with the saved status and note, else Leave for
// a student on leave, else Present. Holiday saves the whole class-section
// as HOLIDAY, so it disables the rows; it can't be used while a department
// narrows the list.

type AttendanceEntryFormProps = {
  kind: AttendanceKind;
  search: AttendanceSearch;
  sheet: AttendanceSheet;
  save: (input: unknown) => Promise<ActionResult>;
};

const CELL = "border-r border-border px-4 last:border-r-0";
const HEAD = `${CELL} h-11 text-left font-medium whitespace-nowrap text-muted-foreground`;

export function AttendanceEntryForm({
  kind,
  search,
  sheet,
  save,
}: AttendanceEntryFormProps) {
  const titleId = useId();
  const holidayHintId = useId();
  const holidayAllowed = kind === "daily" && search.departmentId === null;
  const [resolver] = useState(() => zodResolver(attendanceEntrySchema));
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AttendanceEntryInput, unknown, AttendanceEntryValues>({
    resolver,
    defaultValues: {
      holiday: holidayAllowed && sheet.holiday,
      rows: sheet.rows.map((row) => ({
        studentId: row.studentId,
        status: row.status,
        note: row.note,
      })),
    },
  });
  const holiday = useWatch({ control, name: "holiday" });
  const saving = isSubmitting;

  async function onValid(): Promise<void> {
    // The form's own values: the server checks them with the same schema.
    const { rows, holiday: isHoliday } = getValues();
    const input =
      kind === "daily"
        ? {
            classId: search.classId,
            sectionId: search.sectionId,
            departmentId: search.departmentId,
            date: search.date,
            holiday: isHoliday,
            rows,
          }
        : {
            classId: search.classId,
            sectionId: search.sectionId,
            subjectId: search.subjectId,
            date: search.date,
            rows,
          };
    try {
      const result = await save(input);
      if (result.ok) {
        toast.success(kind === "daily" ? M.dailySaved : M.subjectSaved);
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(M.saveFailed);
    }
  }

  /** Puts the server's messages under their inputs; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    let shown = false;
    sheet.rows.forEach((_, i) => {
      for (const name of [
        `rows.${i}.status`,
        `rows.${i}.note`,
      ] as const satisfies readonly Path<AttendanceEntryInput>[]) {
        const message = fieldErrors[name];
        if (!message) continue;
        setError(name, { message }, { shouldFocus: !shown });
        shown = true;
      }
    });
    return shown;
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const rowsDisabled = holiday || saving;

  return (
    <Card aria-labelledby={titleId}>
      <CardHeader title="Attendance" titleId={titleId} />
      {sheet.rows.length === 0 ? (
        <EmptyState title={M.noStudents} message="" />
      ) : (
        <form noValidate onSubmit={onSubmit} aria-labelledby={titleId}>
          {kind === "daily" ? (
            <div className="flex flex-wrap items-center gap-x-4 border-b border-border px-6 py-3">
              <Checkbox
                label="Holiday"
                {...register("holiday")}
                disabled={!holidayAllowed || saving}
                aria-describedby={holidayAllowed ? undefined : holidayHintId}
              />
              {holidayAllowed ? null : (
                <p id={holidayHintId} className="text-sm text-muted-foreground">
                  {M.holidayNeedsAllDepartments}
                </p>
              )}
            </div>
          ) : null}
          {sheet.taken ? (
            <div className="px-6 pt-4 pb-1">
              <Alert tone="info" title={M.alreadyTaken} />
            </div>
          ) : null}
          {errors.rows?.message || errors.rows?.root?.message ? (
            <div className="px-6 pt-4 pb-1">
              <Alert
                tone="danger"
                title={errors.rows.message ?? errors.rows.root?.message}
              />
            </div>
          ) : null}
          <div className="mt-3 overflow-x-auto border-y border-border">
            <table className="w-full min-w-[1000px] border-collapse text-sm">
              <caption className="sr-only">
                Attendance on {formatCalendarDate(fromIsoDate(search.date))}
              </caption>
              <thead className="bg-muted/60">
                <tr className="border-b border-border">
                  <th scope="col" className={HEAD}>
                    Student Name
                  </th>
                  <th scope="col" className={HEAD}>
                    Roll No
                  </th>
                  <th scope="col" className={HEAD}>
                    Admission No
                  </th>
                  <th scope="col" className={HEAD}>
                    Class (Section)
                  </th>
                  {/* As wide as its radios: the rest goes to the names. */}
                  <th scope="col" className={`${HEAD} w-px`}>
                    Attendance
                  </th>
                  <th scope="col" className={`${HEAD} min-w-52`}>
                    Note
                  </th>
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((row, i) => {
                  const statusError = errors.rows?.[i]?.status?.message;
                  const noteError = errors.rows?.[i]?.note?.message;
                  const noteErrorId = `attendance-note-${row.studentId}-error`;
                  return (
                    <tr
                      key={row.studentId}
                      className="border-b border-border last:border-b-0"
                    >
                      <th
                        scope="row"
                        className={`${CELL} py-2.5 text-left font-normal text-heading`}
                      >
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          {row.name}
                          {row.onLeave ? (
                            <Badge tone="primary">On Leave</Badge>
                          ) : null}
                        </span>
                      </th>
                      <td
                        className={`${CELL} py-2.5 whitespace-nowrap tabular-nums`}
                      >
                        {row.rollNo}
                      </td>
                      <td className={`${CELL} py-2.5 whitespace-nowrap`}>
                        {row.admissionNo}
                      </td>
                      <td className={`${CELL} py-2.5`}>{row.classSection}</td>
                      <td className={`${CELL} py-2.5`}>
                        <div
                          role="radiogroup"
                          aria-label={`Attendance of ${row.name}`}
                          className="flex items-center gap-x-4 whitespace-nowrap"
                        >
                          {(offersLeave(row)
                            ? ROW_STATUSES
                            : ENTRY_STATUSES
                          ).map((status) => (
                            <Radio
                              key={status}
                              value={status}
                              label={STATUS_INFO[status].label}
                              disabled={rowsDisabled}
                              {...register(`rows.${i}.status`)}
                            />
                          ))}
                        </div>
                        {statusError ? (
                          <p className="text-xs text-danger-text">
                            {statusError}
                          </p>
                        ) : null}
                      </td>
                      <td className={`${CELL} py-2.5`}>
                        <TextInput
                          {...register(`rows.${i}.note`)}
                          placeholder="Note"
                          aria-label={`Note for ${row.name}`}
                          maxLength={NOTE_MAX_LENGTH}
                          disabled={rowsDisabled}
                          invalid={Boolean(noteError)}
                          aria-describedby={noteError ? noteErrorId : undefined}
                        />
                        {noteError ? (
                          <p
                            id={noteErrorId}
                            className="mt-1 text-xs text-danger-text"
                          >
                            {noteError}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end px-6 py-5">
            <Button
              type="submit"
              size="lg"
              icon={<Icon icon={SquareCheckBig} size={16} />}
              loading={saving}
              loadingText="Submitting…"
            >
              Submit
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
