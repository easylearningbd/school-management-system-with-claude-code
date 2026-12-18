"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { type Resolver, useForm, useWatch } from "react-hook-form";
import {
  type ClassSectionChoice,
  ClassSectionSelect,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { DateInput, MonthInput } from "@/components/ui/date-input";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { TextInput } from "@/components/ui/text-input";
import type { FieldErrors } from "@/lib/action-result";
import { monthOf } from "../../rules";
import { REPORT_VIEW_LABEL, REPORT_VIEWS, type ReportView } from "../rules";
import {
  REPORT_PARAM,
  reportDefaults,
  type ReportSearch,
  reportQuery,
  reportSearchSchema,
  type ReportValues,
} from "../schemas";

// The report's Filtering card (Daily Attendance Report 2.png): View *,
// Class *, Section *, Month, Date, Roll Number, then Reset and Search.
// Details View reads the Date and Short View the Month, so the other one
// is disabled. Search checks them and opens the report's URL; Reset opens
// the bare page, which starts again from the defaults.

type ReportFiltersProps = {
  /** The page's path: Search opens it with the report's query. */
  path: string;
  classes: readonly ClassSectionChoice[];
  /** What the URL holds (the page mounts a new card for each URL). */
  values: ReportValues;
  /** The server's messages for an odd URL (a future date, a made-up id). */
  errors: FieldErrors;
  /** todayAtSchool() on the server, so both sides agree on "today". */
  today: string;
};

export function ReportFilters({
  path,
  classes,
  values,
  errors: urlErrors,
  today,
}: ReportFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [resetting, startReset] = useTransition();
  // Each view checks its own fields: the schema follows the View chosen.
  const [resolver] = useState(() => {
    const byView = {
      details: zodResolver(reportSearchSchema("details", today)),
      short: zodResolver(reportSearchSchema("short", today)),
    };
    const pick: Resolver<ReportValues, unknown, ReportSearch> = (
      formValues,
      context,
      options,
    ) =>
      byView[formValues.view === "short" ? "short" : "details"](
        formValues,
        context,
        options,
      );
    return pick;
  });
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<ReportValues, unknown, ReportSearch>({
    resolver,
    defaultValues: values,
  });
  const view = useWatch({ control, name: "view" }) as ReportView;

  useEffect(() => {
    for (const name of Object.keys(REPORT_PARAM) as (keyof ReportValues)[]) {
      const message = urlErrors[name];
      if (message) setError(name, { message });
    }
  }, [urlErrors, setError]);

  function onValid(search: ReportSearch): void {
    startSearch(() => router.push(`${path}?${reportQuery(search)}`));
  }

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onValid)}
      className="flex flex-col gap-6 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3 xl:grid-cols-6">
        <FormField id="view" label="View" required error={errors.view?.message}>
          {(field) => (
            <Select
              {...field}
              {...register("view", {
                // The other view's field is no longer checked.
                onChange: () => clearErrors(["month", "date"]),
              })}
            >
              {REPORT_VIEWS.map((option) => (
                <option key={option} value={option}>
                  {REPORT_VIEW_LABEL[option]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <ClassSectionSelect
          control={control}
          classField="class"
          sectionField="section"
          choices={classes}
          classError={errors.class?.message}
          sectionError={errors.section?.message}
        />
        <FormField id="month" label="Month" error={errors.month?.message}>
          {(field) => (
            <MonthInput
              {...field}
              {...register("month")}
              max={monthOf(today)}
              disabled={view !== "short"}
            />
          )}
        </FormField>
        <FormField id="date" label="Date" error={errors.date?.message}>
          {(field) => (
            <DateInput
              {...field}
              {...register("date")}
              placeholder="Select a date"
              max={today}
              disabled={view === "short"}
            />
          )}
        </FormField>
        <FormField id="roll" label="Roll Number" error={errors.roll?.message}>
          {(field) => (
            <TextInput
              {...field}
              {...register("roll")}
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              placeholder="Roll Number"
            />
          )}
        </FormField>
      </div>
      <div className="flex justify-end gap-3">
        <Button
          variant="outline"
          size="lg"
          loading={resetting}
          loadingText="Resetting…"
          onClick={() => {
            // Also when the URL is the bare page already.
            reset(reportDefaults(today));
            startReset(() => router.push(path));
          }}
        >
          Reset
        </Button>
        <Button
          type="submit"
          size="lg"
          icon={<Icon icon={Search} size={16} />}
          loading={searching}
          loadingText="Searching…"
        >
          Search
        </Button>
      </div>
    </form>
  );
}
