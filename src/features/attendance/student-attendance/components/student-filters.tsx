"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { DateInput, MonthInput } from "@/components/ui/date-input";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import type { FieldErrors } from "@/lib/action-result";
import { monthOf } from "../../rules";
import { REPORT_VIEW_LABEL } from "../../report/rules";
import {
  STUDENT_PARAM,
  type StudentSearch,
  studentQuery,
  studentSearchSchema,
  type StudentValues,
} from "../schemas";

// S-10's Filtering card (Student Dashboard/Attendance 2.png): View ("Select
// an item", Short View, Details View), Month, Date, then Search. The Date
// narrows the Details View to one day, so Short View disables it. Search
// checks them and opens the search's URL.

type StudentFiltersProps = {
  path: string;
  values: StudentValues;
  errors: FieldErrors;
  today: string;
};

export function StudentFilters({
  path,
  values,
  errors: urlErrors,
  today,
}: StudentFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [resolver] = useState(() => zodResolver(studentSearchSchema(today)));
  const {
    control,
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<StudentValues, unknown, StudentSearch>({
    resolver,
    defaultValues: values,
  });
  const view = useWatch({ control, name: "view" });

  useEffect(() => {
    for (const name of Object.keys(STUDENT_PARAM) as (keyof StudentValues)[]) {
      const message = urlErrors[name];
      if (message) setError(name, { message });
    }
  }, [urlErrors, setError]);

  function onValid(search: StudentSearch): void {
    startSearch(() => router.push(`${path}?${studentQuery(search)}`));
  }

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onValid)}
      className="flex flex-col gap-6 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
        <FormField id="view" label="View" error={errors.view?.message}>
          {(field) => (
            <Select
              {...field}
              {...register("view", {
                onChange: () => clearErrors("date"),
              })}
            >
              <option value="">Select an item</option>
              <option value="short">{REPORT_VIEW_LABEL.short}</option>
              <option value="details">{REPORT_VIEW_LABEL.details}</option>
            </Select>
          )}
        </FormField>
        <FormField id="month" label="Month" error={errors.month?.message}>
          {(field) => (
            <MonthInput
              {...field}
              {...register("month")}
              max={monthOf(today)}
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
      </div>
      <div className="flex justify-end">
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
