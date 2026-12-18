"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import {
  ClassSectionSelect,
  type ClassSectionChoice,
} from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage } from "@/components/shared/form-page";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult, FieldErrors } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import {
  MARKS_REGISTER_NOUNS,
  MARKS_REGISTER_PATH,
  marksRegisterEditPath,
  type MarksEditorRole,
} from "../../entities";
import {
  getMarksExamTypes,
  getMarksGrid,
  getMarksSubjects,
  type MarksSubjectChoice,
} from "../actions";
import type { Choice, MarksGrid } from "../queries";
import { MARKS_REGISTER_MESSAGES as M } from "../rules";
import {
  createMarksRegisterSchema,
  withGridChecks,
  type CreateMarksRegisterInput,
  type CreateMarksRegisterValues,
} from "../schemas";
import { MarksGridTable } from "./marks-grid";

// A-24 / T-09 Marks Register add (Marks Register Add 2.png): Class *,
// Section *, Exam Type * and Subject *, filled in that order; changing one
// clears the ones after it. Once all four are chosen the grid loads, or,
// when the subject's marks are entered already, their Edit page opens. The
// marks are checked here and again on the server with the same rules.

type MarksRegisterFormProps = {
  role: MarksEditorRole;
  classes: readonly ClassSectionChoice[];
  save: (values: unknown) => Promise<ActionResult<{ id: number }>>;
};

type Values = CreateMarksRegisterInput;

const m = recordMessages(MARKS_REGISTER_NOUNS);

/** The grid's rows as the form holds them: nothing entered yet. */
function blankRows(grid: MarksGrid): Values["rows"] {
  return grid.rows.map((row) => ({
    studentId: row.studentId,
    absent: false,
    marks: grid.parts.map((part) => ({ partId: part.id, mark: "" })),
  }));
}

export function MarksRegisterForm({
  role,
  classes,
  save,
}: MarksRegisterFormProps) {
  const router = useRouter();
  const list = MARKS_REGISTER_PATH[role];
  const [examTypes, setExamTypes] = useState<Choice[] | null>(null);
  const [subjects, setSubjects] = useState<MarksSubjectChoice[] | null>(null);
  const [grid, setGrid] = useState<MarksGrid | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Saved (or opening an Edit page): the button stays busy until it opens.
  const [leaving, setLeaving] = useState(false);
  // Each request takes a ticket; an answer for an older choice is dropped.
  const ticket = useRef(0);

  // The marks' checks need the grid's parts: a new resolver per grid.
  const resolver = useMemo(
    () =>
      zodResolver(withGridChecks(createMarksRegisterSchema, grid?.parts ?? [])),
    [grid],
  );
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, CreateMarksRegisterValues>({
    resolver,
    defaultValues: {
      classId: "",
      sectionId: "",
      examTypeId: "",
      examAssignId: "",
      rows: [],
    },
  });
  const { fields, replace } = useFieldArray({ control, name: "rows" });
  const rows = useWatch({ control, name: "rows" });

  /** Forgets everything after the step that changed. */
  function clearFrom(step: "examType" | "subject" | "grid"): void {
    ticket.current += 1;
    setLoading(false);
    setLoadError(null);
    if (step === "examType") {
      setExamTypes(null);
      setValue("examTypeId", "");
    }
    if (step !== "grid") {
      setSubjects(null);
      setValue("examAssignId", "");
    }
    setGrid(null);
    replace([]);
    clearErrors("rows");
  }

  /** Runs a load for the current choices; drops it if they change meanwhile. */
  async function load<T>(
    request: () => Promise<ActionResult<T>>,
    apply: (data: T) => void,
  ): Promise<void> {
    const mine = ++ticket.current;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await request();
      if (mine !== ticket.current) return;
      if (result.ok && result.data !== undefined) apply(result.data);
      else setLoadError(result.ok ? M.loadFailed : result.error);
    } catch {
      if (mine === ticket.current) setLoadError(M.loadFailed);
    } finally {
      if (mine === ticket.current) setLoading(false);
    }
  }

  function onPairChange(classId: string, sectionId: string): void {
    clearFrom("examType");
    if (classId === "" || sectionId === "") return;
    void load(
      () => getMarksExamTypes({ classId, sectionId }),
      (data) => setExamTypes(data.examTypes),
    );
  }

  function onExamTypeChange(examTypeId: string): void {
    clearFrom("subject");
    if (examTypeId === "") return;
    const { classId, sectionId } = getValues();
    void load(
      () => getMarksSubjects({ classId, sectionId, examTypeId }),
      (data) => setSubjects(data.subjects),
    );
  }

  /** The subject's marks are entered already: edit them instead. */
  function openExisting(registerId: number, subjectName: string): void {
    toast.info(M.alreadyEntered(subjectName));
    setLeaving(true);
    router.push(marksRegisterEditPath(role, registerId));
  }

  function onSubjectChange(examAssignId: string): void {
    clearFrom("grid");
    const choice = subjects?.find((s) => String(s.id) === examAssignId);
    if (!choice) return;
    if (choice.registerId !== null) {
      openExisting(choice.registerId, choice.label);
      return;
    }
    void load(
      () => getMarksGrid(choice.id),
      (data) => {
        if (data.kind === "exists") {
          openExisting(data.registerId, data.subjectName);
          return;
        }
        setGrid(data.grid);
        replace(blankRows(data.grid));
      },
    );
  }

  async function onValid(values: CreateMarksRegisterValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(M.created);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (result.code === "EXISTS" && result.existingId !== undefined) {
        openExisting(result.existingId, grid?.subjectName ?? "");
        return;
      }
      if (!showServerErrors(result.fieldErrors)) toast.error(result.error);
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  /** Puts the server's messages under their inputs; false when there are none. */
  function showServerErrors(fieldErrors: FieldErrors | undefined): boolean {
    if (!fieldErrors) return false;
    const names: Path<Values>[] = [
      "classId",
      "sectionId",
      "examTypeId",
      "examAssignId",
      "rows",
    ];
    getValues("rows").forEach((row, i) =>
      row.marks.forEach((_, j) => names.push(`rows.${i}.marks.${j}.mark`)),
    );
    let shown = false;
    for (const name of names) {
      const message = fieldErrors[name];
      if (!message) continue;
      setError(name, { message }, { shouldFocus: !shown });
      shown = true;
    }
    return shown;
  }

  /** The first wrong mark, scrolled to (the summary sits over the grid). */
  function onInvalid(): void {
    document
      .getElementById("marks-grid-error")
      ?.scrollIntoView({ block: "nearest" });
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid, onInvalid));
  const rowsError = errors.rows?.message ?? errors.rows?.root?.message;
  const pairChosen = examTypes !== null;
  const saving = isSubmitting || leaving;

  return (
    <FormPage
      title="Marks Register"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Marks Register", href: list },
        { label: "Add New" },
      ]}
      cardTitle="Marks Register"
      cancelHref={list}
      submitLabel="Submit"
      savingLabel="Submitting…"
      submitIcon={<Icon icon={SquareCheckBig} size={16} />}
      saving={saving}
      onSubmit={onSubmit}
    >
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-4">
        <ClassSectionSelect
          control={control}
          classField="classId"
          sectionField="sectionId"
          choices={classes}
          classError={errors.classId?.message}
          sectionError={errors.sectionId?.message}
          onPairChange={onPairChange}
        />
        <FormField
          id="examTypeId"
          label="Exam Type"
          required
          error={errors.examTypeId?.message}
          hint={
            pairChosen && examTypes.length === 0 ? M.noExamTypes : undefined
          }
        >
          {(field) => (
            <Select
              {...field}
              disabled={!pairChosen || examTypes.length === 0}
              {...register("examTypeId", {
                onChange: (event) => onExamTypeChange(event.target.value),
              })}
            >
              <option value="">Select Exam Type</option>
              {(examTypes ?? []).map((type) => (
                <option key={type.id} value={String(type.id)}>
                  {type.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="examAssignId"
          label="Subject"
          required
          error={errors.examAssignId?.message}
        >
          {(field) => (
            <Select
              {...field}
              disabled={subjects === null}
              {...register("examAssignId", {
                onChange: (event) => onSubjectChange(event.target.value),
              })}
            >
              <option value="">Select Subject</option>
              {(subjects ?? []).map((subject) => (
                <option key={subject.id} value={String(subject.id)}>
                  {subject.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          {M.loading}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-sm text-danger-text">
          {loadError}
        </p>
      ) : null}
      {grid ? (
        <MarksGridTable
          grid={grid}
          rowKeys={fields.map((field) => field.id)}
          markInput={(row, part) => register(`rows.${row}.marks.${part}.mark`)}
          absentInput={(row) =>
            register(`rows.${row}.absent`, {
              // Ticking clears the row; unticking gives empty inputs.
              onChange: () => {
                grid.parts.forEach((_, part) =>
                  setValue(`rows.${row}.marks.${part}.mark`, ""),
                );
                grid.parts.forEach((_, part) =>
                  clearErrors(`rows.${row}.marks.${part}.mark`),
                );
              },
            })
          }
          isAbsent={(row) => rows?.[row]?.absent === true}
          markError={(row, part) =>
            errors.rows?.[row]?.marks?.[part]?.mark?.message
          }
          error={rowsError}
          disabled={saving}
        />
      ) : null}
    </FormPage>
  );
}
