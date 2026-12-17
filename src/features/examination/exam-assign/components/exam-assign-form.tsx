"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors as FormErrors,
  type Path,
  type UseFormRegister,
} from "react-hook-form";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { MultiSelect } from "@/components/shared/multi-select";
import type { MultiSelectOption } from "@/components/shared/multi-select-options";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { parseRecordId, recordMessages } from "@/lib/record";
import { EXAM_ASSIGN_NOUNS, EXAMINATION_PATH } from "../../entities";
import type { AssignableSubject } from "../actions";
import type { ExamAssignFormOptions } from "../queries";
import {
  DEFAULT_PART_TITLE,
  EXAM_ASSIGN_MESSAGES as M,
  markLabel,
  totalOf,
} from "../rules";
import {
  examAssignSchema,
  type ExamAssignInput,
  type ExamAssignValues,
} from "../schemas";
import { MarksCard } from "./marks-card";

// A-22 Exam Assign add (Exam Assign Add 2.png): Exam Type (several), Class,
// its Section checkboxes and Subjects (several: only those in the Subject
// Assign of every ticked section). Each chosen subject gets a card of mark
// rows (Title + Marks) with its live total. Submit makes one assign per
// exam type x section x subject, all or none (BR-E2, OQ-15); then back to
// the list. An assign that exists already is named in a banner and nothing
// is saved.

type ExamAssignFormProps = {
  options: ExamAssignFormOptions;
  loadSubjects: (input: {
    classId: number;
    sectionIds: number[];
  }) => Promise<ActionResult<{ subjects: AssignableSubject[] }>>;
  save: (values: unknown) => Promise<ActionResult<{ count: number }>>;
};

type SubjectChoices = {
  options: MultiSelectOption<number>[];
  loading: boolean;
  failed: boolean;
};

type FormControl = Control<ExamAssignInput, unknown, ExamAssignValues>;

const NO_SUBJECTS: SubjectChoices = {
  options: [],
  loading: false,
  failed: false,
};
const LIST = EXAMINATION_PATH.examAssign;
const m = recordMessages(EXAM_ASSIGN_NOUNS);
const DEFAULTS: ExamAssignInput = {
  examTypeIds: [],
  classId: "",
  sectionIds: [],
  subjects: [],
};

const toIds = (values: readonly (string | number)[] | undefined): number[] =>
  (values ?? []).map(Number);

export function ExamAssignForm({
  options,
  loadSubjects,
  save,
}: ExamAssignFormProps) {
  const router = useRouter();
  const [subjects, setSubjects] = useState<SubjectChoices>(NO_SUBJECTS);
  const request = useRef(0);
  const [duplicates, setDuplicates] = useState<string | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  // The cards' checks name the subject. useForm takes the resolver of the
  // latest render, so the names are those offered now.
  const resolver = useMemo(
    () =>
      zodResolver(
        examAssignSchema(
          (id) =>
            subjects.options.find((option) => option.id === id)?.label ?? "",
        ),
      ),
    [subjects.options],
  );

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ExamAssignInput, unknown, ExamAssignValues>({
    resolver,
    defaultValues: DEFAULTS,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "subjects",
  });
  const [classValue, sectionValues, typeValues, cards] = useWatch({
    control,
    name: ["classId", "sectionIds", "examTypeIds", "subjects"],
  });
  const schoolClass = options.classes.find(
    (choice) => String(choice.id) === String(classValue),
  );
  const chosenSections = toIds(sectionValues);
  const chosenSubjects = (cards ?? []).map((card) => Number(card.subjectId));
  const count =
    toIds(typeValues).length * chosenSections.length * chosenSubjects.length;

  useEffect(() => {
    if (duplicates) bannerRef.current?.scrollIntoView({ block: "center" });
  }, [duplicates]);

  /** Drops the cards of subjects no longer offered. */
  function keepCards(offered: readonly number[]): void {
    const gone = getValues("subjects")
      .map((card, index) =>
        offered.includes(Number(card.subjectId)) ? -1 : index,
      )
      .filter((index) => index >= 0);
    if (gone.length > 0) remove(gone);
  }

  /**
   * Asks for the subjects every ticked section has. Ticking fast sends
   * several requests: only the last one's answer counts.
   */
  async function refreshSubjects(sectionIds: number[]): Promise<void> {
    const ticket = ++request.current;
    const classId = parseRecordId(String(getValues("classId")));
    if (classId === null || sectionIds.length === 0) {
      setSubjects(NO_SUBJECTS);
      keepCards([]);
      return;
    }
    setSubjects((now) => ({ ...now, loading: true, failed: false }));
    let result: ActionResult<{ subjects: AssignableSubject[] }>;
    try {
      result = await loadSubjects({ classId, sectionIds });
    } catch {
      // The request itself failed (offline, server down).
      result = { ok: false, error: M.loadSubjectsFailed };
    }
    if (ticket !== request.current) return;
    if (!result.ok || !result.data) {
      setSubjects((now) => ({ ...now, loading: false, failed: true }));
      return;
    }
    const offered = result.data.subjects;
    setSubjects({ options: offered, loading: false, failed: false });
    keepCards(offered.map((subject) => subject.id));
  }

  /** The Subjects chips: a new one adds its card, a removed one drops it. */
  function chooseSubjects(next: number[]): void {
    const current = getValues("subjects").map((card) => Number(card.subjectId));
    const gone = current
      .map((id, index) => (next.includes(id) ? -1 : index))
      .filter((index) => index >= 0);
    if (gone.length > 0) remove(gone);
    for (const id of next) {
      if (current.includes(id)) continue;
      append(
        { subjectId: id, parts: [{ title: DEFAULT_PART_TITLE, mark: "" }] },
        // Keep the focus in Subjects: more may be chosen.
        { shouldFocus: false },
      );
    }
  }

  async function onValid(values: ExamAssignValues): Promise<void> {
    setDuplicates(null);
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(M.created(result.data?.count ?? 0));
        setLeaving(true);
        router.push(LIST);
        return;
      }
      if (result.code === "DUPLICATE") {
        setDuplicates(result.error);
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  /** Puts the server's messages under their fields; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const fieldNames: Path<ExamAssignInput>[] = [
      "examTypeIds",
      "classId",
      "sectionIds",
      "subjects",
    ];
    getValues("subjects").forEach((card, i) => {
      fieldNames.push(`subjects.${i}.subjectId`, `subjects.${i}.parts`);
      card.parts.forEach((_, j) =>
        fieldNames.push(
          `subjects.${i}.parts.${j}.title`,
          `subjects.${i}.parts.${j}.mark`,
        ),
      );
    });
    let shown = false;
    for (const name of fieldNames) {
      const message = fieldErrors[name];
      if (!message) continue;
      setError(name, { message }, { shouldFocus: !shown });
      shown = true;
    }
    return shown;
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const subjectsError =
    errors.subjects?.message ?? errors.subjects?.root?.message;
  let subjectsHint: string | undefined;
  if (subjects.failed) subjectsHint = M.loadSubjectsFailed;
  else if (
    chosenSections.length > 0 &&
    !subjects.loading &&
    subjects.options.length === 0
  ) {
    subjectsHint = M.noCommonSubjects;
  }

  return (
    <FormPage
      title="Exam Assign"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH.admin },
        { label: "Exam Assign", href: LIST },
        { label: "Add New" },
      ]}
      cardTitle="Exam Assign"
      cancelHref={LIST}
      submitLabel="Submit"
      savingLabel="Submitting…"
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      {duplicates ? (
        <div ref={bannerRef}>
          <Alert tone="danger" title={duplicates} />
        </div>
      ) : null}

      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <FormField
          id="examTypeIds"
          label="Exam Type"
          required
          error={errors.examTypeIds?.message}
        >
          {(fieldProps) => (
            <Controller
              control={control}
              name="examTypeIds"
              render={({ field }) => (
                <MultiSelect
                  {...fieldProps}
                  ref={field.ref}
                  value={toIds(field.value)}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={options.examTypes}
                  placeholder="Select Exam Type"
                  emptyText={M.noExamTypeFound}
                />
              )}
            />
          )}
        </FormField>
        <FormField
          id="classId"
          label="Class"
          required
          error={errors.classId?.message}
        >
          {(fieldProps) => (
            <Select
              {...fieldProps}
              {...register("classId", {
                // Another class has other sections and subjects.
                onChange: () => {
                  setValue("sectionIds", []);
                  void refreshSubjects([]);
                },
              })}
            >
              <option value="">Select Class</option>
              {options.classes.map((choice) => (
                <option key={choice.id} value={String(choice.id)}>
                  {choice.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <Controller
          control={control}
          name="sectionIds"
          render={({ field }) => (
            <FormFieldset
              id="sectionIds"
              legend="Section"
              required
              error={errors.sectionIds?.message}
              hint={
                schoolClass && schoolClass.sections.length === 0
                  ? M.noSections
                  : undefined
              }
            >
              {(schoolClass?.sections ?? []).map((section, index) => (
                <Checkbox
                  key={section.id}
                  // Errors move focus to the first checkbox.
                  ref={index === 0 ? field.ref : undefined}
                  name={field.name}
                  value={section.id}
                  label={section.label}
                  checked={chosenSections.includes(section.id)}
                  onBlur={field.onBlur}
                  onChange={(event) => {
                    const next = event.target.checked
                      ? [...chosenSections, section.id]
                      : chosenSections.filter((id) => id !== section.id);
                    field.onChange(next);
                    void refreshSubjects(next);
                  }}
                />
              ))}
            </FormFieldset>
          )}
        />

        <FormField
          id="subjects"
          label="Subjects"
          required
          error={subjectsError}
          hint={subjectsHint}
        >
          {(fieldProps) => (
            <MultiSelect
              {...fieldProps}
              value={chosenSubjects}
              onChange={chooseSubjects}
              options={subjects.options}
              placeholder="Select Subject"
              emptyText={
                subjects.loading ? M.loadingSubjects : M.noSubjectFound
              }
              disabled={chosenSections.length === 0 || subjects.loading}
            />
          )}
        </FormField>
      </div>

      {fields.length > 0 ? (
        <div className="grid items-start gap-6 md:grid-cols-2">
          {fields.map((card, index) => (
            <SubjectCard
              key={card.id}
              index={index}
              control={control}
              register={register}
              errors={errors}
              subjectName={
                subjects.options.find(
                  (option) => option.id === Number(card.subjectId),
                )?.label ?? ""
              }
            />
          ))}
        </div>
      ) : null}

      <p
        aria-live="polite"
        className="min-h-5 text-right text-sm font-medium text-muted-foreground"
      >
        {count > 0 ? M.willCreate(count) : null}
      </p>
    </FormPage>
  );
}

/** One chosen subject's card: its own rows (a nested field array) and total. */
function SubjectCard({
  index,
  control,
  register,
  errors,
  subjectName,
}: {
  index: number;
  control: FormControl;
  register: UseFormRegister<ExamAssignInput>;
  errors: FormErrors<ExamAssignInput>;
  subjectName: string;
}) {
  const addRef = useRef<HTMLButtonElement>(null);
  const { fields, append, remove } = useFieldArray({
    control,
    name: `subjects.${index}.parts`,
  });
  const parts = useWatch({ control, name: `subjects.${index}.parts` });
  const total = markLabel(
    totalOf((parts ?? []).map((part) => String(part.mark ?? ""))),
  );
  const cardErrors = errors.subjects?.[index];
  const partErrors = cardErrors?.parts;
  return (
    <MarksCard
      idPrefix={`subjects-${index}`}
      subjectName={subjectName}
      rows={fields}
      titleInput={(row) => register(`subjects.${index}.parts.${row}.title`)}
      markInput={(row) => register(`subjects.${index}.parts.${row}.mark`)}
      rowErrors={(row) => ({
        title: partErrors?.[row]?.title?.message,
        mark: partErrors?.[row]?.mark?.message,
      })}
      error={
        cardErrors?.subjectId?.message ??
        partErrors?.message ??
        partErrors?.root?.message
      }
      total={total}
      onAdd={() => append({ title: "", mark: "" })}
      onRemove={remove}
      addRef={addRef}
    />
  );
}
