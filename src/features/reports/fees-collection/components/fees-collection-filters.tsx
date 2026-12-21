"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import {
  type ClassSectionChoice,
  ClassSectionSelect,
} from "@/components/shared/class-section-select";
import { FormFieldset } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Icon } from "@/components/ui/icon";
import type { FieldErrors } from "@/lib/action-result";
import { REPORTS_PATH } from "../../entities";
import {
  collectionDefaults,
  collectionQuery,
  collectionSearchSchema,
  type CollectionValues,
} from "../schemas";

// The Filtering card of Fees Collection (Fees Collection 2.png): Class,
// Section (Class Setup's sections; both optional) and Date, a From and a
// To in one cell (no range-picker library), then Reset and Search. Search
// checks the dates and opens the report's URL; Reset opens the bare page,
// which starts again from this month.

type FeesCollectionFiltersProps = {
  classes: readonly ClassSectionChoice[];
  /** What the URL holds (the page mounts a new card for each URL). */
  values: CollectionValues;
  /** The server's messages for odd dates in the URL. */
  errors: FieldErrors;
  /** todayAtSchool() on the server, so both sides agree on "today". */
  today: string;
};

export function FeesCollectionFilters({
  classes,
  values,
  errors: urlErrors,
  today,
}: FeesCollectionFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [resetting, startReset] = useTransition();
  const [resolver] = useState(() => zodResolver(collectionSearchSchema(today)));
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CollectionValues>({ resolver, defaultValues: values });

  useEffect(() => {
    for (const name of ["from", "to"] as const) {
      const message = urlErrors[name];
      if (message) setError(name, { message });
    }
  }, [urlErrors, setError]);

  function onValid(search: CollectionValues): void {
    startSearch(() =>
      router.push(`${REPORTS_PATH.feesCollection}?${collectionQuery(search)}`),
    );
  }

  // One line under the Date cell: From's message first.
  const dateError = errors.from?.message ?? errors.to?.message;
  const describedBy = dateError ? "date-error" : undefined;

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onValid)}
      className="flex flex-col gap-6 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
        <ClassSectionSelect
          control={control}
          classField="class"
          sectionField="section"
          choices={classes}
          required={false}
        />
        <FormFieldset id="date" legend="Date" error={dateError} layout="column">
          <div className="grid grid-cols-2 gap-3">
            <DateInput
              id="from"
              {...register("from")}
              aria-label="From date"
              aria-describedby={describedBy}
              invalid={Boolean(errors.from)}
              placeholder="From"
              pickerLabel="Choose the From date"
              max={today}
            />
            <DateInput
              id="to"
              {...register("to")}
              aria-label="To date"
              aria-describedby={describedBy}
              invalid={Boolean(errors.to)}
              placeholder="To"
              pickerLabel="Choose the To date"
              max={today}
            />
          </div>
        </FormFieldset>
      </div>
      <div className="flex justify-end gap-3">
        <Button
          variant="outline"
          size="lg"
          loading={resetting}
          loadingText="Resetting…"
          onClick={() => {
            // Also when the URL is the bare page already.
            reset(collectionDefaults(today));
            startReset(() => router.push(REPORTS_PATH.feesCollection));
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
