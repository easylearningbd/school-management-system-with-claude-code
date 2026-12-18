"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import type { FieldErrors } from "@/lib/action-result";
import { todayAtSchool } from "@/lib/format";
import type { AttendanceKind } from "../entities";
import type { AttendanceOptions } from "../queries";
import {
  type AttendanceSearch,
  attendanceSearchSchema,
  pairKey,
  type SearchValues,
  searchQuery,
} from "../schemas";

// The Filtering card of the entry pages. Daily (Daily Attendance 2.png):
// Class, Section, Select Department (optional), Date (today by default).
// Subject (Subject Attendance 2.png): Date, Class, Section, Subject (the
// class-section's assigned subjects). Search checks them and opens the
// search's URL, so a refresh or a shared link shows the same grid. A date
// can't be after today at the school; the picker stops there too.

type AttendanceFiltersProps = {
  kind: AttendanceKind;
  /** The page's path: Search opens it with the search's query. */
  path: string;
  options: AttendanceOptions;
  /** What the URL holds (the page mounts a new card for each URL). */
  values: SearchValues;
  /** The server's messages for an odd URL (a future date, a made-up id). */
  errors: FieldErrors;
};

export function AttendanceFilters({
  kind,
  path,
  options,
  values,
  errors: urlErrors,
}: AttendanceFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [today] = useState(() => todayAtSchool());
  const [resolver] = useState(() =>
    zodResolver(attendanceSearchSchema(kind, today)),
  );
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<SearchValues, unknown, AttendanceSearch>({
    resolver,
    defaultValues: values,
  });
  const [classValue, sectionValue] = useWatch({
    control,
    name: ["class", "section"],
  });

  useEffect(() => {
    for (const name of [
      "class",
      "section",
      "department",
      "subject",
      "date",
    ] as const) {
      const message = urlErrors[name];
      if (message) setError(name, { message });
    }
  }, [urlErrors, setError]);

  function onValid(search: AttendanceSearch): void {
    startSearch(() => router.push(`${path}?${searchQuery(kind, search)}`));
  }

  const subjects =
    sectionValue === ""
      ? []
      : (options.subjects[pairKey(classValue, sectionValue)] ?? []);

  const dateField = (
    <FormField id="date" label="Date" required error={errors.date?.message}>
      {(field) => (
        <DateInput
          {...field}
          {...register("date")}
          placeholder="Select a date"
          max={today}
        />
      )}
    </FormField>
  );

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onValid)}
      className="flex flex-col gap-6 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        {kind === "subject" ? dateField : null}
        <ClassSectionSelect
          control={control}
          classField="class"
          sectionField="section"
          choices={options.classes}
          classError={errors.class?.message}
          sectionError={errors.section?.message}
          // Another class-section has other subjects.
          onPairChange={() => setValue("subject", "")}
        />
        {kind === "daily" ? (
          <FormField
            id="department"
            label="Select Department"
            error={errors.department?.message}
          >
            {(field) => (
              <Select {...field} {...register("department")}>
                <option value="">Select Department</option>
                {options.departments.map((department) => (
                  <option key={department.id} value={String(department.id)}>
                    {department.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ) : (
          <FormField
            id="subject"
            label="Subject"
            required
            error={errors.subject?.message}
          >
            {(field) => (
              <Select
                {...field}
                {...register("subject")}
                disabled={sectionValue === ""}
              >
                <option value="">Select Subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={String(subject.id)}>
                    {subject.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}
        {kind === "daily" ? dateField : null}
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          size="lg"
          loading={searching}
          loadingText="Searching…"
        >
          Search
        </Button>
      </div>
    </form>
  );
}
