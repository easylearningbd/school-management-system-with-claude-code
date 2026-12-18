"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Card, CardHeader } from "@/components/shared/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/sonner";
import { TextInput } from "@/components/ui/text-input";
import type { ActionResult } from "@/lib/action-result";
import { fileUrl } from "@/lib/file-type";
import { SUBMISSION_MESSAGES as M, sameMark } from "../rules";
import {
  documentMarksSchema,
  type DocumentMarksInput,
  type DocumentMarksValues,
  type SubmissionAnswers,
  type SubmissionRow,
  type SubmissionsView,
} from "../schemas";
import { AnswersDialog } from "./answers-dialog";

// The Submissions page's table (our design system; no screenshot): every
// student who gets the homework, and anyone else who submitted it, by
// name. Columns: Student - (Admission No), Status, Submitted At, Answer,
// Evaluated Marks. Documents: the marks are inputs (0 to the homework's
// marks) and one Save saves the changed rows. Quiz: "View answers" opens
// the answers modal, where the hand-marked questions get their marks; the
// table shows "Pending (2 to mark)" until every answer is marked.

type SubmissionsTableProps = {
  view: SubmissionsView;
  /** Where to go when the homework is gone. */
  listHref: string;
  saveMarks: (input: unknown) => Promise<ActionResult>;
  loadAnswers: (
    submissionId: number,
  ) => Promise<ActionResult<SubmissionAnswers>>;
  saveAnswers: (submissionId: number, input: unknown) => Promise<ActionResult>;
};

export function SubmissionsTable(props: SubmissionsTableProps) {
  return props.view.type === "DOCUMENTS" ? (
    <DocumentMarks {...props} />
  ) : (
    <QuizSubmissions {...props} />
  );
}

const HEAD = "h-11 px-5 text-left font-medium text-muted-foreground";
const CELL = "border-l border-border px-5 py-2.5";

/** The table both types share; the last two cells are the type's own. */
function SubmissionsGrid({
  view,
  answerCell,
  markCell,
}: {
  view: SubmissionsView;
  answerCell: (row: SubmissionRow) => ReactNode;
  markCell: (row: SubmissionRow) => ReactNode;
}) {
  if (view.rows.length === 0) {
    return (
      <p className="m-6 rounded-lg border border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {M.noStudents}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-sm">
        <caption className="sr-only">
          Submissions of {view.subjectName}, {view.classSection}
        </caption>
        <thead className="bg-muted/60">
          <tr className="border-b border-border">
            <th scope="col" className={HEAD}>
              Student - (Admission No)
            </th>
            <th scope="col" className={`${HEAD} border-l border-border`}>
              Status
            </th>
            <th scope="col" className={`${HEAD} border-l border-border`}>
              Submitted At
            </th>
            <th scope="col" className={`${HEAD} border-l border-border`}>
              Answer
            </th>
            <th scope="col" className={`${HEAD} border-l border-border`}>
              Evaluated Marks
            </th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => (
            <tr
              key={row.studentId}
              className="border-b border-border last:border-b-0 hover:bg-muted/40"
            >
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-normal text-heading"
              >
                {row.label}
              </th>
              <td className={CELL}>
                {row.submission ? (
                  <Badge tone="success">{M.submitted}</Badge>
                ) : (
                  <Badge tone="danger">{M.notSubmitted}</Badge>
                )}
              </td>
              <td className={`${CELL} whitespace-nowrap`}>
                {row.submission?.submittedAt ?? <None />}
              </td>
              <td className={CELL}>
                {row.submission ? answerCell(row) : <None />}
              </td>
              <td className={CELL}>
                {row.submission ? markCell(row) : <None />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function None() {
  return <span aria-label="None">—</span>;
}

function submittedLabel(view: SubmissionsView): string {
  return `${M.submitted} ${M.submittedOf(view.submitted, view.rows.length)}`;
}

// ---------------------------------------------------------------- Documents

function DocumentMarks({ view, listHref, saveMarks }: SubmissionsTableProps) {
  const router = useRouter();
  const submitted = view.rows.flatMap((row) =>
    row.submission ? [{ row, submission: row.submission }] : [],
  );
  // The form's row of each submission, by its id.
  const formIndex = new Map(
    submitted.map(({ submission }, index) => [submission.id, index]),
  );
  const [resolver] = useState(() =>
    zodResolver(documentMarksSchema(view.marks)),
  );
  const [stale, setStale] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DocumentMarksInput, unknown, DocumentMarksValues>({
    resolver,
    defaultValues: {
      rows: submitted.map(({ submission }) => ({
        submissionId: submission.id,
        updatedAt: submission.updatedAt,
        mark: submission.evaluatedMark ?? "",
      })),
    },
  });
  const typed = useWatch({ control, name: "rows" });
  const changed = (typed ?? []).filter(
    (row, index) =>
      !sameMark(row.mark, submitted[index]?.submission.evaluatedMark ?? null),
  ).length;

  async function onValid(values: DocumentMarksValues): Promise<void> {
    const rows = values.rows.filter(
      (row, index) =>
        !sameMark(row.mark, submitted[index]?.submission.evaluatedMark ?? null),
    );
    if (rows.length === 0) return;
    const result = await saveMarks({ rows });
    if (result.ok) {
      toast.success(M.saved);
      router.refresh();
      return;
    }
    toast.error(result.error);
    if (result.code === "NOT_FOUND") {
      router.push(listHref);
      return;
    }
    if (result.code === "STALE") {
      setStale(true);
      return;
    }
    for (const [path, message] of Object.entries(result.fieldErrors ?? {})) {
      // "rows.0.mark" of the rows sent: that submission's form row.
      const sent = rows[Number(path.split(".")[1])];
      const index = sent ? formIndex.get(sent.submissionId) : undefined;
      if (index !== undefined && message) {
        setError(`rows.${index}.mark`, { message });
      }
    }
  }

  return (
    <Card>
      <CardHeader title="Students" description={submittedLabel(view)} />
      <form noValidate onSubmit={handleSubmit(onValid)}>
        {stale ? (
          <div className="px-6 pt-5">
            <Alert tone="warning" title={M.stale}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => router.refresh()}
              >
                Reload
              </Button>
            </Alert>
          </div>
        ) : null}
        <SubmissionsGrid
          view={view}
          answerCell={(row) =>
            row.submission?.file ? (
              <a
                href={fileUrl(row.submission.file.id)}
                aria-label={`Download the answer of ${row.name}`}
                className="inline-flex items-center gap-1.5 font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon icon={Download} size={16} />
                Download
              </a>
            ) : (
              <None />
            )
          }
          markCell={(row) => {
            const index = row.submission
              ? formIndex.get(row.submission.id)
              : undefined;
            if (index === undefined) return <None />;
            const message = errors.rows?.[index]?.mark?.message;
            const id = `evaluated-${row.studentId}`;
            return (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <div className="w-32">
                    <TextInput
                      id={id}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={view.marks}
                      step="0.01"
                      placeholder="0"
                      aria-label={`Evaluated Marks, ${row.name}`}
                      aria-describedby={message ? `${id}-error` : undefined}
                      invalid={Boolean(message)}
                      disabled={isSubmitting}
                      {...register(`rows.${index}.mark`)}
                    />
                  </div>
                  <span className="text-muted-foreground">/ {view.marks}</span>
                </div>
                {message ? (
                  <p id={`${id}-error`} className="text-xs text-danger-text">
                    {message}
                  </p>
                ) : null}
              </div>
            );
          }}
        />
        {submitted.length > 0 ? (
          <footer className="flex justify-end border-t border-border px-6 py-4">
            <Button
              type="submit"
              size="lg"
              disabled={changed === 0}
              loading={isSubmitting}
              loadingText="Saving…"
            >
              Save
            </Button>
          </footer>
        ) : null}
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- Quiz

function QuizSubmissions({
  view,
  listHref,
  loadAnswers,
  saveAnswers,
}: SubmissionsTableProps) {
  const router = useRouter();
  const [opened, setOpened] = useState<{
    row: SubmissionRow;
    answers: SubmissionAnswers | null;
  } | null>(null);

  async function open(row: SubmissionRow): Promise<void> {
    const submission = row.submission;
    if (!submission) return;
    setOpened({ row, answers: null });
    const result = await loadAnswers(submission.id);
    if (result.ok && result.data) {
      const answers = result.data;
      // Still the row the modal shows (not closed or another one meanwhile).
      setOpened((current) =>
        current?.row === row ? { row, answers } : current,
      );
      return;
    }
    toast.error(result.ok ? M.loadFailed : result.error);
    setOpened(null);
    if (!result.ok && result.code === "NOT_FOUND") router.refresh();
  }

  return (
    <Card>
      <CardHeader title="Students" description={submittedLabel(view)} />
      <SubmissionsGrid
        view={view}
        answerCell={(row) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`View the answers of ${row.name}`}
            disabled={opened !== null}
            onClick={() => void open(row)}
          >
            View answers
          </Button>
        )}
        markCell={(row) => {
          const submission = row.submission;
          if (!submission) return <None />;
          if (submission.evaluatedMark !== null) {
            return `${submission.evaluatedMark} / ${view.marks}`;
          }
          return submission.unmarked > 0 ? (
            <Badge tone="warning">{M.pending(submission.unmarked)}</Badge>
          ) : (
            <None />
          );
        }}
      />
      <AnswersDialog
        row={opened?.row ?? null}
        answers={opened?.answers ?? null}
        listHref={listHref}
        save={saveAnswers}
        onClose={() => setOpened(null)}
      />
    </Card>
  );
}
