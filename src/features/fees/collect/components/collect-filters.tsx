"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import {
  SearchableSelect,
  type SearchableOption,
} from "@/components/shared/searchable-select";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextInput } from "@/components/ui/text-input";
import { FEES_PATH } from "../../entities";
import { getCollectStudentChoices } from "../actions";
import {
  collectSearchQuery,
  FEES_COLLECT_MESSAGES as M,
  NAME_MAX_LENGTH,
} from "../rules";

// The Filtering card of Fees Collect (Fees Collect 2.png): Class, Section
// (Class Setup's sections), Select Student (the class-section's students
// who have fees, type to filter) and Name (name or admission no), all
// optional. Search opens the search's URL with every filter, the empty
// ones too, so a refresh or a shared link shows the same list.

export type CollectFilterValues = {
  classId: string;
  sectionId: string;
  studentId: string;
  name: string;
};

type CollectFiltersProps = {
  classes: readonly ClassSectionChoice[];
  /** What the URL holds (the page mounts a new card for each URL). */
  values: CollectFilterValues;
  /** Select Student's choices for the URL's class-section. */
  students: readonly SearchableOption[];
};

export function CollectFilters({
  classes,
  values,
  students: initialStudents,
}: CollectFiltersProps) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const { control, register, handleSubmit, setValue } =
    useForm<CollectFilterValues>({ defaultValues: values });
  const [students, setStudents] =
    useState<readonly SearchableOption[]>(initialStudents);
  const [studentsNote, setStudentsNote] = useState<string>(
    values.sectionId ? M.noStudents : M.noPairYet,
  );
  // Only the latest class-section's answer counts.
  const request = useRef(0);

  async function loadStudents(classId: string, sectionId: string) {
    setValue("studentId", "");
    setStudents([]);
    const asked = ++request.current;
    if (classId === "" || sectionId === "") {
      setStudentsNote(M.noPairYet);
      return;
    }
    setStudentsNote("Loading…");
    const result = await getCollectStudentChoices({
      classId: Number(classId),
      sectionId: Number(sectionId),
    }).catch(() => null);
    if (asked !== request.current) return;
    if (result?.ok) {
      setStudents(result.data?.students ?? []);
      setStudentsNote(M.noStudents);
    } else {
      setStudentsNote(result?.error ?? M.studentsLoadFailed);
    }
  }

  function onSearch(search: CollectFilterValues): void {
    startSearch(() =>
      router.push(`${FEES_PATH.collect}?${collectSearchQuery(search)}`),
    );
  }

  return (
    <form
      noValidate
      aria-label="Filtering"
      onSubmit={handleSubmit(onSearch)}
      className="flex flex-col gap-6 px-6 pt-5 pb-6"
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={classes}
          required={false}
          onPairChange={(classId, sectionId) =>
            void loadStudents(classId, sectionId)
          }
        />
        <FormField id="studentId" label="Select Student">
          {(field) => (
            <Controller
              control={control}
              name="studentId"
              render={({ field: student }) => (
                <SearchableSelect
                  {...field}
                  ref={student.ref}
                  name={student.name}
                  value={student.value}
                  onChange={student.onChange}
                  onBlur={student.onBlur}
                  options={students}
                  placeholder="Select Student"
                  emptyText={studentsNote}
                />
              )}
            />
          )}
        </FormField>
        <FormField id="name" label="Name">
          {(field) => (
            <TextInput
              {...field}
              {...register("name")}
              placeholder="Name"
              maxLength={NAME_MAX_LENGTH}
              autoComplete="off"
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
