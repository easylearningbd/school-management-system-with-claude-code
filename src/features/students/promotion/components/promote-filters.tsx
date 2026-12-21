"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import type { FieldErrors } from "@/lib/action-result";
import type { PromoteSessionChoice } from "../queries";
import {
  type PromoteSearch,
  promoteSearchQuery,
  promoteSearchSchema,
  type PromoteSearchValues,
} from "../schemas";

// The "Promote Student" card (Promote Students 2.png): Class * and Section *
// (the class-section the students are in), then "Promote Students In Next
// Session": Promote Session * (SAME, the working session, or NEXT, the
// following year), Promote Class *, Promote Section *. A hint under Promote
// Session says what the choice does. Search checks them and opens the
// search's URL, so a refresh or a shared link shows the same list.

type PromoteFiltersProps = {
  /** The page's path: Search opens it with the search's query. */
  path: string;
  classes: readonly ClassSectionChoice[];
  sessions: readonly PromoteSessionChoice[];
  /** What the URL holds (the page mounts a new card for each URL). */
  values: PromoteSearchValues;
  /** The server's messages for an odd URL (a made-up id, a closed session). */
  errors: FieldErrors;
};

const FIELDS = ["class", "section", "session", "toClass", "toSection"] as const;

export function PromoteFilters({
  path,
  classes,
  sessions,
  values,
  errors: urlErrors,
}: PromoteFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [resolver] = useState(() => zodResolver(promoteSearchSchema));
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PromoteSearchValues, unknown, PromoteSearch>({
    resolver,
    defaultValues: values,
  });
  const session = useWatch({ control, name: "session" });
  const hint = sessions.find((choice) => choice.value === session)?.hint;

  useEffect(() => {
    for (const name of FIELDS) {
      const message = urlErrors[name];
      if (message) setError(name, { message });
    }
  }, [urlErrors, setError]);

  function onValid(search: PromoteSearch): void {
    const refused = sessions.find((s) => s.value === search.target)?.error;
    if (refused) {
      setError("session", { message: refused }, { shouldFocus: true });
      return;
    }
    startSearch(() => router.push(`${path}?${promoteSearchQuery(search)}`));
  }

  return (
    <form
      noValidate
      aria-label="Promote Student"
      onSubmit={handleSubmit(onValid)}
      className="flex flex-col gap-5 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <ClassSectionSelect
          control={control}
          classField="class"
          sectionField="section"
          choices={classes}
          classError={errors.class?.message}
          sectionError={errors.section?.message}
        />
      </div>
      <h3 className="text-lg font-semibold text-heading">
        Promote Students In Next Session
      </h3>
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
        <FormField
          id="session"
          label="Promote Session"
          required
          error={errors.session?.message}
          hint={hint ?? undefined}
        >
          {(field) => (
            <Select {...field} {...register("session")}>
              <option value="">Select Session</option>
              {sessions.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <ClassSectionSelect
          control={control}
          classField="toClass"
          sectionField="toSection"
          choices={classes}
          classLabel="Promote Class"
          sectionLabel="Promote Section"
          classError={errors.toClass?.message}
          sectionError={errors.toSection?.message}
        />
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
