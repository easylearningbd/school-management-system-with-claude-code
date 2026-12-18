"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, type FieldPath, useForm } from "react-hook-form";
import { Card, CardHeader } from "@/components/shared/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField, FormFieldset } from "@/components/shared/form-field";
import { FileField } from "@/components/shared/image-field";
import { useSingleSubmit } from "@/components/shared/record-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Radio } from "@/components/ui/radio";
import { toast } from "@/components/ui/sonner";
import { TextArea } from "@/components/ui/text-area";
import type { ActionResult } from "@/lib/action-result";
import { HOMEWORK_PATH } from "../../entities";
import { ANSWER_TEXT_MAX } from "../../rules";
import {
  type AnswerableQuestion,
  answerPart,
  STUDENT_HOMEWORK_MESSAGES as M,
} from "../rules";
import {
  type StudentHomeworkDetail,
  type SubmissionInput,
  submissionSchema,
  type SubmissionValues,
  toSubmissionFormData,
} from "../schemas";
import { QuestionHeading } from "./question-heading";

// S-06 the submit form of an open homework: a Documents homework takes one
// file (pdf, doc, docx, jpg or png, 5 MB at most); a Quiz an answer to
// every question, each of its type's kind (radios for Single Choice and
// True / False, checkboxes for Multiple Choice, text for Descriptive, a
// file for File Submission). The schema checks it here and again on the
// server; then "You can submit only once. Submit now?" (it can't be
// changed afterwards).

type SubmitHomeworkFormProps = {
  homework: Pick<StudentHomeworkDetail, "type" | "questions">;
  /** submitHomework bound to the homework's id. */
  submit: (formData: FormData) => Promise<ActionResult<{ id: number }>>;
};

/** The form's ids from the answers' (server) paths, e.g. answers.2.text. */
function knownPath(
  path: string,
  questionCount: number,
): FieldPath<SubmissionInput> | null {
  if (path === "file") return "file";
  const match = /^answers\.(\d+)\.(optionIds|text|file)$/.exec(path);
  if (!match || Number(match[1]) >= questionCount) return null;
  return path as FieldPath<SubmissionInput>;
}

export function SubmitHomeworkForm({
  homework,
  submit,
}: SubmitHomeworkFormProps) {
  const router = useRouter();
  const questions: AnswerableQuestion[] = useMemo(
    () =>
      homework.questions.map((question) => ({
        id: question.id,
        type: question.type,
        optionIds: question.options.map((option) => option.id),
      })),
    [homework.questions],
  );
  const schema = useMemo(
    () => submissionSchema(homework.type, questions),
    [homework.type, questions],
  );
  // Checked and waiting for "Submit now?".
  const [pending, setPending] = useState<SubmissionValues | null>(null);
  const [sending, setSending] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SubmissionInput, unknown, SubmissionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      file: undefined,
      answers: questions.map((question) => ({
        questionId: question.id,
        optionIds: [],
        text: "",
        file: undefined,
      })),
    },
  });
  const onSubmit = useSingleSubmit(
    handleSubmit((values) => setPending(values)),
  );

  async function send(values: SubmissionValues): Promise<void> {
    setSending(true);
    try {
      const result = await submit(
        toSubmissionFormData(values, {
          type: homework.type,
          questionIds: questions.map((question) => question.id),
        }),
      );
      setPending(null);
      if (result.ok) {
        toast.success(M.submittedToast);
        // The page shows the submission now.
        router.refresh();
        return;
      }
      toast.error(result.error);
      for (const [path, message] of Object.entries(result.fieldErrors ?? {})) {
        const field = knownPath(path, questions.length);
        if (field && message) setError(field, { type: "server", message });
      }
      if (result.code === "NOT_FOUND") router.push(HOMEWORK_PATH.student);
      // Closed, submitted elsewhere or changed: show the page as it is.
      else if (result.code) router.refresh();
    } catch {
      // The request itself failed (offline, server down).
      setPending(null);
      toast.error(M.submitFailed);
    } finally {
      setSending(false);
    }
  }

  const answerErrors = errors.answers;
  const formError =
    errors.root?.message ??
    (answerErrors && Array.isArray(answerErrors) && answerErrors.some(Boolean)
      ? M.answerEvery
      : undefined);

  return (
    <>
      <form noValidate onSubmit={onSubmit}>
        <Card>
          <CardHeader
            title="Submit Homework"
            description={
              homework.type === "QUIZ"
                ? "Answer every question, then submit. You can submit only once."
                : "Add your file, then submit. You can submit only once."
            }
          />
          <div className="flex flex-col gap-5 px-6 py-5">
            {homework.type === "DOCUMENTS" ? (
              <Controller
                control={control}
                name="file"
                render={({ field: { value, onChange, onBlur } }) => (
                  <FormField
                    id="file"
                    label="Document"
                    required
                    error={errors.file?.message}
                  >
                    {(field) => (
                      <FileField
                        {...field}
                        look="dropzone"
                        kind="document"
                        name="file"
                        label="Document"
                        value={value instanceof File ? value : undefined}
                        onChange={onChange}
                        onBlur={onBlur}
                        onRemove={value ? () => onChange(undefined) : undefined}
                      />
                    )}
                  </FormField>
                )}
              />
            ) : (
              <ol className="flex flex-col gap-4">
                {homework.questions.map((question, index) => {
                  const error = answerError(
                    errors.answers?.[index],
                    answerPart(question.type),
                  );
                  const id = `answer-${question.id}`;
                  return (
                    <li
                      key={question.id}
                      aria-label={`Question ${index + 1}`}
                      className="flex flex-col gap-3 rounded-lg border border-border p-4"
                    >
                      <QuestionHeading
                        number={index + 1}
                        text={question.text}
                        typeLabel={question.typeLabel}
                        mark={question.mark}
                      />
                      {question.type === "DESCRIPTIVE" ? (
                        <FormField
                          id={id}
                          label="Your Answer"
                          required
                          error={error}
                        >
                          {(field) => (
                            <TextArea
                              {...field}
                              {...register(`answers.${index}.text`)}
                              rows={4}
                              maxLength={ANSWER_TEXT_MAX}
                              placeholder="Enter Your Answer"
                            />
                          )}
                        </FormField>
                      ) : question.type === "FILE_SUBMISSION" ? (
                        <Controller
                          control={control}
                          name={`answers.${index}.file`}
                          render={({ field: { value, onChange, onBlur } }) => (
                            <FormField
                              id={id}
                              label="Your File"
                              required
                              error={error}
                            >
                              {(field) => (
                                <FileField
                                  {...field}
                                  look="dropzone"
                                  kind="document"
                                  name={`answers.${index}.file`}
                                  label={`File for question ${index + 1}`}
                                  value={
                                    value instanceof File ? value : undefined
                                  }
                                  onChange={onChange}
                                  onBlur={onBlur}
                                  onRemove={
                                    value
                                      ? () => onChange(undefined)
                                      : undefined
                                  }
                                />
                              )}
                            </FormField>
                          )}
                        />
                      ) : (
                        <Controller
                          control={control}
                          name={`answers.${index}.optionIds`}
                          render={({ field: { value, onChange } }) => {
                            const chosen = (value ?? []).map(Number);
                            const single = question.type !== "MULTIPLE_CHOICE";
                            return (
                              <FormFieldset
                                id={id}
                                legend="Your Answer"
                                required
                                error={error}
                                layout="column"
                              >
                                {question.options.map((option) =>
                                  single ? (
                                    <Radio
                                      key={option.id}
                                      name={id}
                                      label={option.text}
                                      checked={chosen.includes(option.id)}
                                      aria-invalid={error ? true : undefined}
                                      onChange={() => onChange([option.id])}
                                    />
                                  ) : (
                                    <Checkbox
                                      key={option.id}
                                      label={option.text}
                                      checked={chosen.includes(option.id)}
                                      aria-invalid={error ? true : undefined}
                                      onChange={(event) =>
                                        onChange(
                                          event.target.checked
                                            ? [...chosen, option.id]
                                            : chosen.filter(
                                                (other) => other !== option.id,
                                              ),
                                        )
                                      }
                                    />
                                  ),
                                )}
                              </FormFieldset>
                            );
                          }}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-4 border-t border-border px-6 py-4">
            {formError ? (
              <p
                role="alert"
                className="mr-auto flex items-center gap-1.5 text-sm text-danger-text"
              >
                <Icon icon={CircleAlert} size={16} />
                {formError}
              </p>
            ) : null}
            <Button
              type="submit"
              size="lg"
              icon={<Icon icon={Send} size={16} />}
              loading={isSubmitting}
              loadingText="Checking…"
              disabled={sending}
            >
              Submit
            </Button>
          </div>
        </Card>
      </form>
      <ConfirmDialog
        open={pending !== null}
        kind="confirm"
        title={M.confirmTitle}
        description={[M.confirm]}
        confirmLabel="Submit"
        busyLabel="Submitting…"
        busy={sending}
        onConfirm={() => {
          if (pending) void send(pending);
        }}
        onClose={() => setPending(null)}
      />
    </>
  );
}

/** The message of an answer's part, if it has one. */
function answerError(
  errors: unknown,
  part: "optionIds" | "text" | "file",
): string | undefined {
  if (typeof errors !== "object" || errors === null) return undefined;
  const error: unknown = (errors as Record<string, unknown>)[part];
  if (typeof error !== "object" || error === null) return undefined;
  const message: unknown = (error as { message?: unknown }).message;
  return typeof message === "string" ? message : undefined;
}
