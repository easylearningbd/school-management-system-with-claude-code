"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FormPage, FormPageCard } from "@/components/shared/form-page";
import {
  showFieldErrors,
  useSingleSubmit,
} from "@/components/shared/record-form";
import { StatusOptions } from "@/components/shared/status-options";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Radio } from "@/components/ui/radio";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import { DASHBOARD_PATH } from "@/features/auth/rules";
import type { ActionResult } from "@/lib/action-result";
import { recordMessages } from "@/lib/record";
import {
  HOMEWORK_PATH,
  type HomeworkEditorRole,
  QUESTION_NOUNS,
  QUESTION_PATH,
} from "../../entities";
import {
  hasTypedOptions,
  OPTION_COUNTS,
  QUESTION_MESSAGES,
  QUESTION_TEXT_MAX,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPES,
  type QuestionTypeValue,
  TRUE_FALSE_OPTIONS,
} from "../../rules";
import {
  type GroupChoice,
  type QuestionForEdit,
  type QuestionInput,
  questionSchema,
  type QuestionValues,
} from "../schemas";

// A-30 Question Create (Question Create 2.png, Question Create Type.png,
// Question Create Answer.png): the "Question" card on the left (Question
// Type, Question Group, Status, Mark, Question) and the "Answer" card on
// the right, which follows the type:
// - none chosen: empty;
// - Single Choice: Total Option, Option 1…n, Answer (a select);
// - Multiple Choice: Total Option, Option 1…n, Answer (checkboxes);
// - True / False: Answer (True / False);
// - Descriptive, File Submission: a note (a teacher marks it by hand).
// Changing the type clears the answer card; a smaller Total Option drops
// the extra options and their answers. The edit page (no design) is the
// same form, filled in; a question used in homework is read-only but its
// Status (OQ-11).

const Q = QUESTION_MESSAGES;

const FIELDS = [
  "type",
  "questionGroupId",
  "status",
  "mark",
  "questionText",
  "optionCount",
  "options",
  "correct",
] as const;

type QuestionFormProps = {
  role: HomeworkEditorRole;
  /** The question being edited, or null on the add page. */
  question: QuestionForEdit | null;
  groups: readonly GroupChoice[];
  /** createQuestion, or updateQuestion bound to the question's id. */
  save: (input: unknown) => Promise<ActionResult<{ id: number }>>;
};

function defaultsOf(question: QuestionForEdit | null): QuestionInput {
  if (!question) {
    return {
      type: "",
      questionGroupId: "",
      status: "ACTIVE",
      mark: "",
      questionText: "",
      optionCount: "",
      options: [],
      correct: [],
    };
  }
  const typed = hasTypedOptions(question.type);
  return {
    type: question.type,
    questionGroupId: String(question.questionGroupId),
    status: question.status,
    mark: question.mark,
    questionText: question.questionText,
    optionCount: typed ? String(question.options.length) : "",
    options: typed ? question.options.map((option) => option.optionText) : [],
    correct: question.options.flatMap((option, index) =>
      option.isCorrect ? [index] : [],
    ),
  };
}

function isQuestionType(value: string): value is QuestionTypeValue {
  return (QUESTION_TYPES as readonly string[]).includes(value);
}

export function QuestionForm({
  role,
  question,
  groups,
  save,
}: QuestionFormProps) {
  const m = recordMessages(QUESTION_NOUNS);
  const router = useRouter();
  const list = QUESTION_PATH[role];
  const locked = question?.locked ?? false;
  // Saved: the list is opening. The button stays busy until it does.
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    clearErrors,
    control,
    formState: { errors, isSubmitting },
  } = useForm<QuestionInput, unknown, QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: defaultsOf(question),
  });

  const typeValue = String(useWatch({ control, name: "type" }) ?? "");
  const type = isQuestionType(typeValue) ? typeValue : null;
  const optionCount =
    Number(useWatch({ control, name: "optionCount" }) ?? "") || 0;
  const correct = useWatch({ control, name: "correct" }) ?? [];

  /** A new type starts with an empty answer card. */
  function changeType(value: string): void {
    setValue("type", value, { shouldValidate: errors.type !== undefined });
    setValue("optionCount", "");
    setValue("options", []);
    setValue("correct", []);
    clearErrors(["optionCount", "options", "correct"]);
  }

  /** Fewer options drop the last ones and their answers; more add empty ones. */
  function changeOptionCount(value: string): void {
    const count = OPTION_COUNTS.includes(Number(value)) ? Number(value) : 0;
    const options = getValues("options") ?? [];
    setValue("optionCount", value, {
      shouldValidate: errors.optionCount !== undefined,
    });
    setValue(
      "options",
      Array.from({ length: count }, (_, index) => options[index] ?? ""),
    );
    setValue(
      "correct",
      (getValues("correct") ?? []).filter((index) => index < count),
    );
  }

  function setCorrect(next: number[]): void {
    setValue("correct", next, {
      shouldValidate: errors.correct !== undefined,
    });
  }

  async function onValid(values: QuestionValues): Promise<void> {
    try {
      const result = await save(values);
      if (result.ok) {
        toast.success(question ? m.updated : m.created);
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
      // Used in a homework since the page opened: show it locked.
      if (result.code === "STALE") router.refresh();
    } catch {
      // The request itself failed (offline, server down).
      toast.error(m.saveFailed);
    }
  }

  const onSubmit = useSingleSubmit(handleSubmit(onValid));
  const title = question ? "Question Edit" : "Question Create";

  return (
    <FormPage
      title={title}
      breadcrumb={[
        { label: "Home", href: DASHBOARD_PATH[role] },
        { label: "Homeworks", href: HOMEWORK_PATH[role] },
        { label: "Question List", href: list },
        { label: question ? "Edit" : "Add New" },
      ]}
      cancelHref={list}
      submitLabel={question ? "Update" : "Submit"}
      savingLabel={question ? "Updating…" : "Submitting…"}
      submitIcon={<Icon icon={SquareCheckBig} size={16} />}
      saving={isSubmitting || leaving}
      onSubmit={onSubmit}
    >
      {locked ? <Alert tone="warning" title={Q.locked} /> : null}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <FormPageCard title="Question">
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <FormField
              id="type"
              label="Question Type"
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
                  <option value="">Select Type</option>
                  {QUESTION_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {QUESTION_TYPE_LABEL[value]}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              id="questionGroupId"
              label="Question Group"
              required
              error={errors.questionGroupId?.message}
            >
              {(field) => (
                <Select
                  {...field}
                  {...register("questionGroupId")}
                  disabled={locked}
                >
                  <option value="">Select Question Group</option>
                  {groups.map((group) => (
                    <option key={group.id} value={String(group.id)}>
                      {group.name}
                    </option>
                  ))}
                </Select>
              )}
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
            <FormField
              id="mark"
              label="Mark"
              required
              error={errors.mark?.message}
            >
              {(field) => (
                <TextInput
                  {...field}
                  {...register("mark")}
                  disabled={locked}
                  autoComplete="off"
                  inputMode="decimal"
                  placeholder="Enter Mark"
                />
              )}
            </FormField>
            <div className="md:col-span-2">
              <FormField
                id="questionText"
                label="Question"
                required
                error={errors.questionText?.message}
              >
                {(field) => (
                  <TextInput
                    {...field}
                    {...register("questionText")}
                    disabled={locked}
                    autoComplete="off"
                    maxLength={QUESTION_TEXT_MAX}
                    placeholder="Enter Question"
                  />
                )}
              </FormField>
            </div>
          </div>
        </FormPageCard>

        <FormPageCard title="Answer">
          {type === null ? null : type === "DESCRIPTIVE" ||
            type === "FILE_SUBMISSION" ? (
            <p className="text-sm text-muted-foreground">{Q.noAnswerNeeded}</p>
          ) : type === "TRUE_FALSE" ? (
            <FormFieldset
              id="correct"
              legend="Answer"
              required
              layout="column"
              error={errors.correct?.message}
            >
              {TRUE_FALSE_OPTIONS.map((label, index) => (
                <Radio
                  key={label}
                  name="trueFalseAnswer"
                  label={label}
                  value={label}
                  disabled={locked}
                  checked={correct[0] === index}
                  onChange={() => setCorrect([index])}
                />
              ))}
            </FormFieldset>
          ) : (
            <div className="flex flex-col gap-5">
              <FormField
                id="optionCount"
                label="Total Option"
                required
                error={errors.optionCount?.message}
              >
                {(field) => (
                  <Select
                    {...field}
                    {...register("optionCount")}
                    disabled={locked}
                    onChange={(event) => changeOptionCount(event.target.value)}
                  >
                    <option value="">Select Option</option>
                    {OPTION_COUNTS.map((count) => (
                      <option key={count} value={String(count)}>
                        {count}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              {optionCount > 0 ? (
                <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
                  {Array.from({ length: optionCount }, (_, index) => (
                    <FormField
                      key={index}
                      id={`options-${index}`}
                      label={`Option ${index + 1}`}
                      required
                      error={errors.options?.[index]?.message}
                    >
                      {(field) => (
                        <TextInput
                          {...field}
                          {...register(`options.${index}`)}
                          disabled={locked}
                          autoComplete="off"
                          maxLength={255}
                          placeholder="Enter option"
                        />
                      )}
                    </FormField>
                  ))}
                </div>
              ) : null}
              {errors.options?.message ? (
                <p role="alert" className="text-xs text-danger-text">
                  {errors.options.message}
                </p>
              ) : null}
              {type === "SINGLE_CHOICE" ? (
                <FormField
                  id="correct"
                  label="Answer"
                  required
                  error={errors.correct?.message}
                >
                  {(field) => (
                    <Select
                      {...field}
                      disabled={locked}
                      value={correct[0] === undefined ? "" : String(correct[0])}
                      onChange={(event) =>
                        setCorrect(
                          event.target.value === ""
                            ? []
                            : [Number(event.target.value)],
                        )
                      }
                    >
                      <option value="">Select Option</option>
                      {Array.from({ length: optionCount }, (_, index) => (
                        <option key={index} value={String(index)}>
                          {`Option ${index + 1}`}
                        </option>
                      ))}
                    </Select>
                  )}
                </FormField>
              ) : optionCount > 0 ? (
                <FormFieldset
                  id="correct"
                  legend="Answer"
                  required
                  layout="column"
                  error={errors.correct?.message}
                >
                  {Array.from({ length: optionCount }, (_, index) => (
                    <Checkbox
                      key={index}
                      label={`Option ${index + 1}`}
                      disabled={locked}
                      checked={correct.includes(index)}
                      onChange={(event) =>
                        setCorrect(
                          event.target.checked
                            ? [...correct, index].sort((a, b) => a - b)
                            : correct.filter((other) => other !== index),
                        )
                      }
                    />
                  ))}
                </FormFieldset>
              ) : null}
            </div>
          )}
        </FormPageCard>
      </div>
    </FormPage>
  );
}
