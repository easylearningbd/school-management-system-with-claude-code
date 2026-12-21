"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import {
  type ClassSectionChoice,
  ClassSectionSelect,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { REPORTS_PATH } from "../../entities";
import {
  dueFeesQuery,
  type DueFeesValues,
  NO_DUE_FEES_FILTER,
} from "../schemas";

// The Filtering card of Due Fees (Due Fees 2.png): Class, Section (Class
// Setup's sections) and Select Fees Type, then Reset and Search. All are
// optional: Search opens the report's URL with the filters chosen, Reset
// the bare page (every due fee).

type DueFeesFiltersProps = {
  classes: readonly ClassSectionChoice[];
  types: readonly { id: number; label: string }[];
  /** What the URL holds (the page mounts a new card for each URL). */
  values: DueFeesValues;
};

export function DueFeesFilters({
  classes,
  types,
  values,
}: DueFeesFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [resetting, startReset] = useTransition();
  const { control, register, handleSubmit, reset } = useForm<DueFeesValues>({
    defaultValues: values,
  });

  function onSearch(search: DueFeesValues): void {
    const query = dueFeesQuery(search);
    startSearch(() =>
      router.push(
        query ? `${REPORTS_PATH.dueFees}?${query}` : REPORTS_PATH.dueFees,
      ),
    );
  }

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onSearch)}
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
        <FormField id="type" label="Select Fees Type">
          {(field) => (
            <Select {...field} {...register("type")}>
              <option value="">Select Fees Type</option>
              {types.map((type) => (
                <option key={type.id} value={String(type.id)}>
                  {type.label}
                </option>
              ))}
            </Select>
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
            reset(NO_DUE_FEES_FILTER);
            startReset(() => router.push(REPORTS_PATH.dueFees));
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
