import { CircleCheck, CircleX, Download } from "lucide-react";
import { Card, CardHeader } from "@/components/shared/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { fileUrl } from "@/lib/file-type";
import { cn } from "@/lib/utils";
import { STUDENT_HOMEWORK_MESSAGES as M } from "../rules";
import type { StudentAnswerView, StudentHomeworkDetail } from "../schemas";
import { QuestionHeading } from "./question-heading";

// S-06 a submitted homework, read-only: when it was submitted, the
// evaluated marks, and the student's file or answers with each question's
// mark ("Not marked yet" until a teacher marks it). The correct options
// show only once the Submission Date has passed: before then the page
// gets no isCorrect at all (getStudentHomework).

/** A file the student submitted, as a download link. */
function SubmittedFile({
  file,
  label,
}: {
  file: { id: number; name: string };
  label: string;
}) {
  return (
    <a
      href={fileUrl(file.id)}
      aria-label={label}
      className="inline-flex items-center gap-1.5 text-sm font-medium wrap-anywhere text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Icon icon={Download} size={16} />
      {file.name}
    </a>
  );
}

/** The options of a choice question: the chosen ones, and right or wrong. */
function ChosenOptions({
  options,
  answer,
}: {
  options: StudentHomeworkDetail["questions"][number]["options"];
  answer: StudentAnswerView | undefined;
}) {
  const chosen = new Set(answer?.optionIds ?? []);
  return (
    <ul className="flex flex-col gap-2">
      {options.map((option) => {
        const picked = chosen.has(option.id);
        // Known only after the Submission Date (null before).
        const right = option.isCorrect;
        return (
          <li
            key={option.id}
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm",
              picked ? "border-primary/40 bg-primary-soft" : "border-border",
            )}
          >
            {right === true ? (
              <span className="text-success-text">
                <Icon icon={CircleCheck} size={16} />
                <span className="sr-only">Correct: </span>
              </span>
            ) : right === false && picked ? (
              <span className="text-danger-text">
                <Icon icon={CircleX} size={16} />
                <span className="sr-only">Wrong: </span>
              </span>
            ) : null}
            <span className="min-w-0 flex-1 wrap-anywhere">{option.text}</span>
            {picked ? (
              <Badge tone="primary" dot={false}>
                Your answer
              </Badge>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function SubmittedHomework({
  homework,
}: {
  homework: StudentHomeworkDetail;
}) {
  const submission = homework.submission;
  if (!submission) return null;
  return (
    <Card>
      <CardHeader title="Your Submission" />
      <div className="flex flex-col gap-5 px-6 py-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">Submitted At</dt>
            <dd className="text-heading">{submission.submittedAt}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">Evaluated Marks</dt>
            <dd className="text-heading">
              {submission.evaluatedMarks === null
                ? M.notMarked
                : `${submission.evaluatedMarks} / ${homework.marks}`}
            </dd>
          </div>
          {homework.type === "DOCUMENTS" ? (
            <div className="flex flex-col gap-1 sm:col-span-2">
              <dt className="text-sm text-muted-foreground">Your File</dt>
              <dd>
                {submission.file ? (
                  <SubmittedFile
                    file={submission.file}
                    label={`Download your file ${submission.file.name}`}
                  />
                ) : (
                  "—"
                )}
              </dd>
            </div>
          ) : null}
        </dl>
        {homework.type === "QUIZ" ? (
          <ol className="flex flex-col gap-4">
            {homework.questions.map((question, index) => {
              const answer = submission.answers[question.id];
              const mark = answer?.mark ?? null;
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
                    markText={
                      mark === null
                        ? `Mark: ${M.notMarked}`
                        : `Mark: ${mark} / ${question.mark}`
                    }
                  />
                  {question.type === "DESCRIPTIVE" ? (
                    <p className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line wrap-anywhere">
                      {answer?.text ?? "—"}
                    </p>
                  ) : question.type === "FILE_SUBMISSION" ? (
                    answer?.file ? (
                      <SubmittedFile
                        file={answer.file}
                        label={`Download your file for question ${index + 1}`}
                      />
                    ) : (
                      <p className="text-sm">—</p>
                    )
                  ) : (
                    <ChosenOptions options={question.options} answer={answer} />
                  )}
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
    </Card>
  );
}
