"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, CircleX, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { cn } from "@/lib/utils";
import { QuestionHeading } from "../../student-homework/components/question-heading";
import { SUBMISSION_MESSAGES as M } from "../rules";
import {
  answerMarksSchema,
  type AnswerMarksInput,
  type AnswerMarksValues,
  type AnsweredQuestion,
  type SubmissionAnswers,
  type SubmissionRow,
} from "../schemas";

// "View answers" of a quiz submission: each question with the student's
// answer (the options with ✓ correct and ✗ a wrong choice, the text, or
// the file) and its mark. Choice answers were marked on submit and are
// read-only; a Descriptive or File Submission answer gets an input from 0
// to the question's mark (blank: not marked yet). Save stores them, and
// the submission's Evaluated Marks once every answer is marked.

type AnswersDialogProps = {
  /** The row whose answers are open; null: closed. */
  row: SubmissionRow | null;
  /** Its answers; null while they load. */
  answers: SubmissionAnswers | null;
  listHref: string;
  save: (submissionId: number, input: unknown) => Promise<ActionResult>;
  onClose: () => void;
};

export function AnswersDialog({
  row,
  answers,
  listHref,
  save,
  onClose,
}: AnswersDialogProps) {
  const router = useRouter();
  const formId = useId();
  const [saving, setSaving] = useState(false);
  const handMarked = answers?.questions.some((question) => !question.auto);

  return (
    <Dialog
      open={row !== null}
      title={M.answersTitle}
      description={row?.label}
      className="w-[760px]"
      onClose={onClose}
      footer={
        handMarked ? (
          <>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Close
            </Button>
            <Button
              type="submit"
              form={formId}
              loading={saving}
              loadingText="Saving…"
            >
              Save
            </Button>
          </>
        ) : undefined
      }
    >
      {answers ? (
        <AnswersForm
          key={`${answers.submissionId}-${answers.updatedAt}`}
          formId={formId}
          answers={answers}
          onSaving={setSaving}
          save={(input) => save(answers.submissionId, input)}
          onDone={(result) => {
            if (result.ok) toast.success(M.saved);
            else toast.error(result.error);
            onClose();
            if (!result.ok && result.code === "NOT_FOUND") {
              router.push(listHref);
            } else {
              router.refresh();
            }
          }}
        />
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Loading…
        </p>
      )}
    </Dialog>
  );
}

function AnswersForm({
  formId,
  answers,
  save,
  onSaving,
  onDone,
}: {
  formId: string;
  answers: SubmissionAnswers;
  save: (input: unknown) => Promise<ActionResult>;
  onSaving: (saving: boolean) => void;
  /** Saved, or refused for good (stale, gone): the modal closes. */
  onDone: (result: ActionResult) => void;
}) {
  const hand = answers.questions.filter((question) => !question.auto);
  // The form's mark of each hand-marked question, by its id.
  const formIndex = new Map(
    hand.map((question, index) => [question.id, index]),
  );
  const [resolver] = useState(() =>
    zodResolver(
      answerMarksSchema(
        hand.map((question) => ({ id: question.id, mark: question.mark })),
      ),
    ),
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AnswerMarksInput, unknown, AnswerMarksValues>({
    resolver,
    defaultValues: {
      updatedAt: answers.updatedAt,
      marks: hand.map((question) => ({
        questionId: question.id,
        mark: question.answerMark ?? "",
      })),
    },
  });

  async function onValid(values: AnswerMarksValues): Promise<void> {
    onSaving(true);
    try {
      const result = await save(values);
      if (!result.ok && result.fieldErrors && !result.code) {
        toast.error(result.error);
        for (const [path, message] of Object.entries(result.fieldErrors)) {
          if (/^marks\.\d+\.mark$/.test(path) && message) {
            setError(path as `marks.${number}.mark`, { message });
          }
        }
        return;
      }
      onDone(result);
    } finally {
      onSaving(false);
    }
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(onValid)}>
      <ol className="flex flex-col gap-4">
        {answers.questions.map((question, number) => {
          const index = formIndex.get(question.id);
          const message =
            index === undefined
              ? undefined
              : errors.marks?.[index]?.mark?.message;
          const inputId = `${formId}-mark-${question.id}`;
          return (
            <li
              key={question.id}
              aria-label={`Question ${number + 1}`}
              className="flex flex-col gap-3 rounded-lg border border-border p-4"
            >
              <QuestionHeading
                number={number + 1}
                text={question.text}
                typeLabel={question.typeLabel}
                mark={question.mark}
                markText={
                  question.auto
                    ? `Mark: ${question.answerMark ?? "—"} / ${question.mark} (auto)`
                    : undefined
                }
              />
              <Answer question={question} number={number + 1} />
              {index === undefined ? null : (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <label htmlFor={inputId} className="text-sm font-medium">
                      Mark
                    </label>
                    <div className="w-28">
                      <TextInput
                        id={inputId}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={question.mark}
                        step="0.01"
                        placeholder={M.notMarked}
                        aria-label={`Mark of question ${number + 1}`}
                        aria-describedby={
                          message ? `${inputId}-error` : undefined
                        }
                        invalid={Boolean(message)}
                        disabled={isSubmitting}
                        {...register(`marks.${index}.mark`)}
                      />
                    </div>
                    <span className="text-sm text-muted-foreground">
                      / {question.mark}
                    </span>
                  </div>
                  {message ? (
                    <p
                      id={`${inputId}-error`}
                      className="text-xs text-danger-text"
                    >
                      {message}
                    </p>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </form>
  );
}

/** The student's answer: the options, the text or the file. */
function Answer({
  question,
  number,
}: {
  question: AnsweredQuestion;
  number: number;
}) {
  if (question.type === "DESCRIPTIVE") {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line wrap-anywhere">
        {question.answerText ?? "—"}
      </p>
    );
  }
  if (question.type === "FILE_SUBMISSION") {
    return question.file ? (
      <a
        href={fileUrl(question.file.id)}
        aria-label={`Download the file of question ${number}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium wrap-anywhere text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Icon icon={Download} size={16} />
        {question.file.name}
      </a>
    ) : (
      <p className="text-sm">—</p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {question.options.map((option) => (
        <li
          key={option.id}
          className={cn(
            "flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm",
            option.chosen
              ? "border-primary/40 bg-primary-soft"
              : "border-border",
          )}
        >
          {option.isCorrect ? (
            <span className="text-success-text">
              <Icon icon={CircleCheck} size={16} />
              <span className="sr-only">Correct: </span>
            </span>
          ) : option.chosen ? (
            <span className="text-danger-text">
              <Icon icon={CircleX} size={16} />
              <span className="sr-only">Wrong: </span>
            </span>
          ) : null}
          <span className="min-w-0 flex-1 wrap-anywhere">{option.text}</span>
          {option.chosen ? (
            <Badge tone="primary" dot={false}>
              Student&apos;s answer
            </Badge>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
