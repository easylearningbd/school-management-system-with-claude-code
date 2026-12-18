"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ClassSectionSelect } from "@/components/shared/class-section-select";
import { FormField } from "@/components/shared/form-field";
import { FormPage, FormPageCard } from "@/components/shared/form-page";
import { FileField } from "@/components/shared/image-field";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { recordMessages } from "@/lib/record";
import {
  HOMEWORK_NOUNS,
  HOMEWORK_PATH,
  type HomeworkEditorRole,
} from "../../entities";
import {
  DESCRIPTION_MAX,
  HOMEWORK_MESSAGES,
  HOMEWORK_TYPE_LABEL,
  HOMEWORK_TYPES,
  markLabel,
  QUIZ_MAX_QUESTIONS,
  quizMarks,
} from "../../rules";
import {
  type HomeworkForEdit,
  type HomeworkFormOptions,
  type HomeworkInput,
  homeworkSchema,
  type HomeworkValues,
  toHomeworkFormData,
} from "../schemas";

// A-27 Homework Add (Homework Add Document.png, Homework Add Quiz.png): the
// "Homework" card in three columns (Class, Section, Subject; Homework Type,
// Marks, Status; Date, Submission Date; Description, Document). A quiz adds
// the "Question List" card: a Question Group select, then that group's
// questions to tick (ticks stay when the group changes); its Marks are the
// ticked questions' sum, read-only. The edit page (no design) is the same
// form, filled in; once students have submitted, the class, subject, type,
// marks and questions are read-only (OQ-10).

const H = HOMEWORK_MESSAGES;

const FIELDS = [
  "classId",
  "sectionId",
  "subjectId",
  "type",
  "marks",
  "status",
  "date",
  "submissionDate",
  "description",
  "document",
  "questionIds",
] as const;

type HomeworkFormProps = {
  role: HomeworkEditorRole;
  /** The homework being edited, or null on the add page. */
  homework: HomeworkForEdit | null;
  options: HomeworkFormOptions;
  /** createHomework, or updateHomework bound to the homework's id. */
  save: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

function defaultsOf(homework: HomeworkForEdit | null): HomeworkInput {
  if (!homework) {
    return {
      classId: "",
      sectionId: "",
      subjectId: "",
      type: "",
      marks: "",
      status: "ACTIVE",
      date: "",
      submissionDate: "",
      description: "",
      document: undefined,
      removeDocument: false,
      questionIds: [],
    };
  }
  return {
    classId: String(homework.classId),
    sectionId: String(homework.sectionId),
    subjectId: String(homework.subjectId),
    type: homework.type,
    marks: homework.marks,
    status: homework.status,
    date: homework.date,
    submissionDate: homework.submissionDate,
    description: homework.description,
    document: undefined,
    removeDocument: false,
    questionIds: homework.questionIds,
  };
}

export function HomeworkForm({
  role,
  homework,
  options,
  save,
}: HomeworkFormProps) {
  const m = recordMessages(HOMEWORK_NOUNS);
  const router = useRouter();
  const list = HOMEWORK_PATH[role];
  const locked = homework?.locked ?? false;
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    clearErrors,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm<HomeworkInput, unknown, HomeworkValues>({
    resolver: zodResolver(homeworkSchema),
    defaultValues: defaultsOf(homework),
  });

  const type = String(useWatch({ control, name: "type" }) ?? "");
  const classId = String(useWatch({ control, name: "classId" }) ?? "");
  const sectionId = String(useWatch({ control, name: "sectionId" }) ?? "");
  const watchedIds = useWatch({ control, name: "questionIds" });
  const removeDocument = useWatch({ control, name: "removeDocument" }) === true;
  const subjects = options.subjects[`${classId}-${sectionId}`] ?? [];
  const quiz = type === "QUIZ";

  // The ticked questions, in the order they were ticked.
  const selectedIds = (watchedIds ?? []).map(Number);
  const selected = selectedIds.flatMap((id) => {
    const question = options.questions.find((q) => q.id === id);
    return question ? [question] : [];
  });
  const quizTotal = markLabel(quizMarks(selected).toFixed(2));
  // The group whose questions the table shows: the first ticked one's.
  const [groupId, setGroupId] = useState(() =>
    String(selected[0]?.groupId ?? ""),
  );
  const groupQuestions = options.questions.filter(
    (question) => String(question.groupId) === groupId,
  );

  /** A new type starts without questions; a quiz's marks are their sum. */
  function changeType(value: string): void {
    setValue("type", value, { shouldValidate: errors.type !== undefined });
    setValue("questionIds", []);
    setValue("marks", value === "QUIZ" ? "0" : "");
    clearErrors(["marks", "questionIds"]);
  }

  function toggleQuestion(id: number, ticked: boolean): void {
    const current = (getValues("questionIds") ?? []).map(Number);
    const next = ticked
      ? [...current.filter((other) => other !== id), id]
      : current.filter((other) => other !== id);
    setValue("questionIds", next, {
      shouldValidate: errors.questionIds !== undefined,
    });
  }

  async function onValid(values: HomeworkValues): Promise<void> {
    try {
      const result = await save(toHomeworkFormData(values));
      if (result.ok) {
        toast.success(homework ? m.updated : m.created);
        setLeaving(true);
        router.push(list);
        return;
      }
      if (showFieldErrors(result.fieldErrors, FIELDS, setError)) return;
      toast.error(result.error);
      if (result.code === "NOT_FOUND") {
        setLeaving(true);
        router.push(list);
      }
      // Submitted since the page opened: show it locked.
      if (result.code === "STALE") router.refresh();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const savedDocument = homework?.document ?? null;

  return (
    <FormPage
      title="Homework"
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Homework", href: list },
        { label: homework ? "Edit" : "Add New" },
      ]}
      cancelHref={list}
      submitLabel={homework ? "Update" : "Submit"}
      savingLabel={homework ? "Updating…" : "Submitting…"}
      submitIcon={<Icon icon={SquareCheckBig} size={16} />}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      {locked ? <Alert tone="warning" title={H.locked} /> : null}
      <FormPageCard
        title="Homework"
        description="Select Class, Subject, And Homework Details"
      >
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
          <ClassSectionSelect
            control={control}
            classField="classId"
            sectionField="sectionId"
            choices={options.classes}
            classError={errors.classId?.message}
            sectionError={errors.sectionId?.message}
            disabled={locked}
            onPairChange={() => setValue("subjectId", "")}
          />
          <FormField
            id="subjectId"
            label="Subject"
            required
            error={errors.subjectId?.message}
          >
            {(field) => (
              <Select
                {...field}
                {...register("subjectId")}
                disabled={locked || sectionId === ""}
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

          <FormField
            id="type"
            label="Homework Type"
            required
            error={errors.type?.message}
          >
            {(field) => (
              <Select
                {...field}
                {...register("type")}
                disabled={locked}
                onChange={(event) => changeType(event.target.value)}
              >
                <option value="">Select Homework Type</option>
                {HOMEWORK_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {HOMEWORK_TYPE_LABEL[value]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField
            id="marks"
            label="Marks"
            required
            error={errors.marks?.message}
            hint={
              quiz ? "The sum of the selected questions' marks." : undefined
            }
          >
            {(field) =>
              quiz ? (
                <TextInput {...field} value={quizTotal} readOnly />
              ) : (
                <TextInput
                  {...field}
                  {...register("marks")}
                  disabled={locked}
                  autoComplete="off"
                  inputMode="decimal"
                  placeholder="Enter Marks"
                />
              )
            }
          </FormField>
          <FormField
            id="status"
            label="Status"
            required
            error={errors.status?.message}
          >
            {(field) => (
              <Select {...field} {...register("status")}>
                <StatusOptions />
              </Select>
            )}
          </FormField>

          <div className="grid gap-x-6 gap-y-5 md:col-span-3 md:grid-cols-2">
            <FormField
              id="date"
              label="Date"
              required
              error={errors.date?.message}
            >
              {(field) => (
                <DateInput
                  {...field}
                  {...register("date")}
                  pickerLabel="Choose the date"
                />
              )}
            </FormField>
            <FormField
              id="submissionDate"
              label="Submission Date"
              required
              error={errors.submissionDate?.message}
            >
              {(field) => (
                <DateInput
                  {...field}
                  {...register("submissionDate")}
                  placeholder="Enter Submission Date"
                  pickerLabel="Choose the submission date"
                />
              )}
            </FormField>
          </div>

          <div className="md:col-span-2">
            <FormField
              id="description"
              label="Description"
              error={errors.description?.message}
            >
              {(field) => (
                <TextArea
                  {...field}
                  {...register("description")}
                  rows={6}
                  maxLength={DESCRIPTION_MAX}
                  placeholder="Enter Description"
                />
              )}
            </FormField>
          </div>
          <FormField
            id="document"
            label="Document"
            error={errors.document?.message}
          >
            {(field) => (
              <Controller
                control={control}
                name="document"
                render={({ field: { value, onChange, onBlur } }) => (
                  <FileField
                    {...field}
                    look="dropzone"
                    kind="document"
                    name="document"
                    label="Document"
                    value={value}
                    onChange={(file) => {
                      onChange(file);
                      // Quick feedback; the server checks the file again.
                      void trigger("document");
                    }}
                    onBlur={onBlur}
                    currentName={
                      removeDocument ? null : (savedDocument?.name ?? null)
                    }
                    currentHref={
                      removeDocument || !savedDocument
                        ? null
                        : fileUrl(savedDocument.id)
                    }
                    onRemove={() => {
                      onChange(undefined);
                      clearErrors("document");
                      if (savedDocument) setValue("removeDocument", true);
                    }}
                  />
                )}
              />
            )}
          </FormField>
        </div>
      </FormPageCard>

      {quiz ? (
        <FormPageCard
          title="Question List"
          description="Select The Questions For This Homework."
        >
          <div className="flex flex-col gap-5">
            <div className="md:w-1/3">
              <FormField id="questionGroup" label="Question Group">
                {(field) => (
                  <Select
                    {...field}
                    value={groupId}
                    onChange={(event) => setGroupId(event.target.value)}
                  >
                    <option value="">Select Question Group</option>
                    {options.groups.map((group) => (
                      <option key={group.id} value={String(group.id)}>
                        {group.label}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            </div>
            {groupId === "" ? null : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table
                  aria-label="Questions of the group"
                  className="w-full min-w-[640px] text-left text-sm"
                >
                  <thead className="bg-muted text-xs font-medium text-muted-foreground">
                    <tr>
                      <th scope="col" className="w-20 px-4 py-3">
                        Select
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Question
                      </th>
                      <th scope="col" className="w-20 px-4 py-3">
                        Mark
                      </th>
                      <th scope="col" className="w-40 px-4 py-3">
                        Type
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupQuestions.map((question) => (
                      <tr key={question.id} className="border-t border-border">
                        <td className="px-4 py-3">
                          <Checkbox
                            label={
                              <span className="sr-only">
                                Select {question.text}
                              </span>
                            }
                            disabled={locked}
                            checked={selectedIds.includes(question.id)}
                            onChange={(event) =>
                              toggleQuestion(question.id, event.target.checked)
                            }
                          />
                        </td>
                        <th
                          scope="row"
                          className="px-4 py-3 font-normal wrap-anywhere text-foreground"
                        >
                          {question.text}
                        </th>
                        <td className="px-4 py-3">{question.mark}</td>
                        <td className="px-4 py-3">{question.typeLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {errors.questionIds?.message ? (
              <p
                id="questionIds-error"
                role="alert"
                className="text-xs text-danger-text"
              >
                {errors.questionIds.message}
              </p>
            ) : null}
          </div>
        </FormPageCard>
      ) : null}

      {quiz ? (
        <p
          aria-live="polite"
          className="text-right text-sm font-medium text-heading"
        >
          Selected: {selected.length}{" "}
          {selected.length === 1 ? "question" : "questions"} · {quizTotal} marks
          {selected.length > QUIZ_MAX_QUESTIONS
            ? ` (at most ${QUIZ_MAX_QUESTIONS})`
            : ""}
        </p>
      ) : null}
    </FormPage>
  );
}
