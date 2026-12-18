"use client";

import { Check } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { markLabel, quizMarks } from "../../rules";
import type { HomeworkQuestionView } from "../schemas";

// The "?" button's dialog on the Homework list (Quiz only): each question
// with its type and mark, the choice options with the correct ones ticked,
// and the total.

export function HomeworkQuestionsDialog({
  questions,
  description,
  onClose,
}: {
  /** The quiz's questions; null keeps the dialog closed. */
  questions: HomeworkQuestionView[] | null;
  /** The homework, under the title: "Three (A) English 08 Dec 2026". */
  description?: string;
  onClose: () => void;
}) {
  const total = markLabel(quizMarks(questions ?? []).toFixed(2));
  return (
    <Dialog
      open={questions !== null}
      title="Questions"
      description={description}
      onClose={onClose}
      className="w-[640px]"
      footer={
        <p className="text-sm font-semibold text-heading">Total: {total}</p>
      }
    >
      <ol className="flex flex-col gap-4">
        {(questions ?? []).map((question, index) => (
          <li
            key={question.id}
            className="rounded-lg border border-border p-4"
            aria-label={`Question ${index + 1}`}
          >
            <p className="text-sm font-medium text-heading">
              {index + 1}. {question.text}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {question.typeLabel} · Mark: {question.mark}
            </p>
            {question.options.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-1.5">
                {question.options.map((option, optionIndex) => (
                  <li
                    key={optionIndex}
                    className="flex items-center gap-2 text-sm text-foreground"
                  >
                    <span
                      className={
                        option.isCorrect
                          ? "inline-flex size-5 flex-none items-center justify-center rounded-full bg-success-bg text-success-text"
                          : "inline-flex size-5 flex-none rounded-full border border-border"
                      }
                    >
                      {option.isCorrect ? (
                        <Icon icon={Check} size={16} />
                      ) : null}
                    </span>
                    {option.isCorrect ? (
                      <span className="sr-only">Correct: </span>
                    ) : null}
                    {option.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </Dialog>
  );
}
