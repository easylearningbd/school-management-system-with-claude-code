"use server";

// A homework's Submissions page (OQ-10: teachers mark; OQ-2/OQ-3: admins
// and teachers alike, through homeworkScope): evaluated marks of Documents
// submissions, and the hand-marked answers of a Quiz submission (choice
// answers were marked on submit and stay as they are). Each save checks
// the role, the working session's homework, the marks against their
// maximums from the database, and that nobody saved the submission since
// the page loaded it: only a save that still finds the loaded updated_at
// moves it on (the row stays locked until the commit), so two editors
// can't overwrite each other unseen. Re-evaluating later is allowed.
import { SESSION_MESSAGES } from "@/features/academic-session/rules";
import { type ActionResult, fieldErrorsByPath } from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import type { HomeworkEditorRole } from "../entities";
import { homeworkScope } from "../homework/queries";
import { refreshHomeworkPages } from "../revalidate";
import { evaluatedTotal, isChoiceType, markLabel } from "../rules";
import { getSubmissionAnswers } from "./queries";
import { SUBMISSION_MESSAGES, toEvaluationMark } from "./rules";
import {
  answerMarksSchema,
  documentMarksSchema,
  type SubmissionAnswers,
} from "./schemas";

const M = SUBMISSION_MESSAGES;

const GONE: ActionResult<never> = {
  ok: false,
  error: M.gone,
  code: "NOT_FOUND",
};
const STALE: ActionResult<never> = {
  ok: false,
  error: M.stale,
  code: "STALE",
};
const FAILED: ActionResult<never> = { ok: false, error: M.saveFailed };

/** Thrown inside a save's transaction to undo its earlier rows. */
class StaleSave extends Error {}

type Editor =
  | { ok: true; role: HomeworkEditorRole; userId: string; sessionId: number }
  | { ok: false; error: string };

async function editor(): Promise<Editor> {
  const { user } = await requireRole("admin", "teacher");
  const session = await getWorkingSession();
  if (!session) return { ok: false, error: SESSION_MESSAGES.none };
  return { ok: true, role: user.role, userId: user.id, sessionId: session.id };
}

/** A loaded updated_at as sent back by the form; null when it isn't one. */
function loadedAt(text: string): Date | null {
  const at = new Date(text);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** The next updated_at: later than the loaded one, even within its ms. */
function nextUpdatedAt(now: Date, loaded: Date): Date {
  return new Date(Math.max(now.getTime(), loaded.getTime() + 1));
}

/** Who evaluated and when, or nobody while the total is not known. */
function evaluation(mark: unknown, userId: string, now: Date) {
  return mark === null
    ? { evaluatedById: null, evaluatedAt: null }
    : { evaluatedById: userId, evaluatedAt: now };
}

/** A refused form: its fields' messages, the first one as the toast. */
function invalidMarks(fieldErrors: Record<string, string | undefined>) {
  const first = Object.values(fieldErrors).find(Boolean);
  return { ok: false as const, error: first ?? M.saveFailed, fieldErrors };
}

/**
 * Documents: saves the changed rows' evaluated marks (0 to the homework's
 * marks; blank = not marked), all or none.
 */
export async function saveDocumentMarks(
  homeworkId: unknown,
  input: unknown,
): Promise<ActionResult> {
  const who = await editor();
  if (!who.ok) return who;
  const id = recordIdSchema.safeParse(homeworkId);
  if (!id.success) return FAILED;

  try {
    const homework = await prisma.homework.findFirst({
      where: {
        id: id.data,
        sessionId: who.sessionId,
        type: "DOCUMENTS",
        ...homeworkScope(who.role),
      },
      select: { marks: true },
    });
    if (!homework) return GONE;
    const parsed = documentMarksSchema(markLabel(homework.marks)).safeParse(
      input,
    );
    if (!parsed.success) return invalidMarks(fieldErrorsByPath(parsed.error));
    const rows = parsed.data.rows.map((row) => ({
      ...row,
      loaded: loadedAt(row.updatedAt),
    }));
    if (rows.some((row) => row.loaded === null)) return STALE;

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        // Checked above: every row has its loaded time.
        const loaded = row.loaded ?? now;
        const mark = toEvaluationMark(row.mark);
        const saved = await tx.homeworkSubmission.updateMany({
          where: {
            id: row.submissionId,
            homeworkId: id.data,
            updatedAt: loaded,
          },
          data: {
            evaluatedMark: mark,
            ...evaluation(mark, who.userId, now),
            updatedAt: nextUpdatedAt(now, loaded),
          },
        });
        if (saved.count !== 1) throw new StaleSave();
      }
    });
  } catch (error) {
    if (error instanceof StaleSave) return STALE;
    logActionError("save homework marks", error);
    return FAILED;
  }
  refreshHomeworkPages();
  return { ok: true };
}

/** "View answers": one quiz submission's answers, for the modal. */
export async function loadSubmissionAnswers(
  homeworkId: unknown,
  submissionId: unknown,
): Promise<ActionResult<SubmissionAnswers>> {
  const who = await editor();
  if (!who.ok) return who;
  const hid = recordIdSchema.safeParse(homeworkId);
  const sid = recordIdSchema.safeParse(submissionId);
  if (!hid.success || !sid.success) return GONE;
  try {
    const answers = await getSubmissionAnswers(
      who.role,
      hid.data,
      sid.data,
      who.sessionId,
    );
    return answers ? { ok: true, data: answers } : GONE;
  } catch (error) {
    logActionError("load homework answers", error);
    return { ok: false, error: M.loadFailed };
  }
}

type AnswerOutcome =
  | { kind: "saved" }
  | { kind: "gone" }
  | { kind: "stale" }
  | { kind: "invalid"; fieldErrors: Record<string, string | undefined> };

/**
 * Quiz: saves one submission's hand marks (Descriptive, File Submission;
 * 0 to the question's mark, blank = not marked). Its evaluated marks
 * become the total once every answer is marked, else stay empty.
 */
export async function saveAnswerMarks(
  homeworkId: unknown,
  submissionId: unknown,
  input: unknown,
): Promise<ActionResult> {
  const who = await editor();
  if (!who.ok) return who;
  const hid = recordIdSchema.safeParse(homeworkId);
  const sid = recordIdSchema.safeParse(submissionId);
  if (!hid.success || !sid.success) return FAILED;

  try {
    const outcome = await prisma.$transaction(
      async (tx): Promise<AnswerOutcome> => {
        const submission = await tx.homeworkSubmission.findFirst({
          where: {
            id: sid.data,
            homework: {
              id: hid.data,
              sessionId: who.sessionId,
              type: "QUIZ",
              ...homeworkScope(who.role),
            },
          },
          select: {
            id: true,
            updatedAt: true,
            homework: {
              select: {
                questions: {
                  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
                  select: { questionId: true },
                },
              },
            },
            answers: {
              select: {
                id: true,
                questionId: true,
                mark: true,
                question: { select: { type: true, mark: true } },
              },
            },
          },
        });
        if (!submission) return { kind: "gone" };
        const byQuestion = new Map(
          submission.answers.map((answer) => [answer.questionId, answer]),
        );
        const hand = submission.homework.questions.flatMap(({ questionId }) => {
          const answer = byQuestion.get(questionId);
          return answer && !isChoiceType(answer.question.type)
            ? [{ id: questionId, mark: markLabel(answer.question.mark) }]
            : [];
        });
        const parsed = answerMarksSchema(hand).safeParse(input);
        if (!parsed.success) {
          const fieldErrors = fieldErrorsByPath(parsed.error);
          // The form showed other questions: an outdated copy.
          if ("root" in fieldErrors) return { kind: "stale" };
          return { kind: "invalid", fieldErrors };
        }
        const loaded = loadedAt(parsed.data.updatedAt);
        if (loaded?.getTime() !== submission.updatedAt.getTime()) {
          return { kind: "stale" };
        }

        const now = new Date();
        const next = nextUpdatedAt(now, submission.updatedAt);
        const claimed = await tx.homeworkSubmission.updateMany({
          where: { id: submission.id, updatedAt: submission.updatedAt },
          data: { updatedAt: next },
        });
        if (claimed.count !== 1) return { kind: "stale" };

        const typed = new Map(
          parsed.data.marks.map((entry) => [
            entry.questionId,
            toEvaluationMark(entry.mark),
          ]),
        );
        for (const answer of submission.answers) {
          const mark = typed.get(answer.questionId);
          if (mark === undefined) continue;
          await tx.homeworkAnswer.update({
            where: { id: answer.id },
            data: { mark },
          });
        }
        const total = evaluatedTotal(
          submission.answers.map((answer) => ({
            mark: typed.has(answer.questionId)
              ? (typed.get(answer.questionId) ?? null)
              : answer.mark,
          })),
        );
        await tx.homeworkSubmission.update({
          where: { id: submission.id },
          data: {
            evaluatedMark: total,
            ...evaluation(total, who.userId, now),
            updatedAt: next,
          },
        });
        return { kind: "saved" };
      },
    );
    if (outcome.kind === "gone") return GONE;
    if (outcome.kind === "stale") return STALE;
    if (outcome.kind === "invalid") return invalidMarks(outcome.fieldErrors);
  } catch (error) {
    if (prismaCode(error) === "P2025") return GONE;
    logActionError("save homework answer marks", error);
    return FAILED;
  }
  refreshHomeworkPages();
  return { ok: true };
}
