"use server";

// S-06 submit a homework (OQ-10): a student only, once, while it is open.
// The homework is the student's (their class-section this session, from
// the session's user: never from the form), Active and open in school
// time; the answers are checked against its questions and the files by
// their content; choice answers are marked now. Everything is written in
// one transaction that first takes a shared lock on the homework row, so
// an editor's save (which locks it for update) can't change it halfway;
// uq_submission_student is the last word against a second submission.
import { getHomeworkClassSection } from "@/features/students/enrollment";
import type { Prisma } from "@/generated/prisma/client";
import { type ActionResult, fieldErrorsByPath } from "@/lib/action-result";
import { prismaCode } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { logActionError } from "@/lib/errors";
import { HOMEWORK_FILE_LIMIT } from "@/lib/file-type";
import { todayAtSchool, toIsoDate } from "@/lib/format";
import { requireRole } from "@/lib/permissions";
import { recordIdSchema } from "@/lib/record";
import { getWorkingSession } from "@/lib/session";
import {
  type CheckedFile,
  checkDocument,
  createFileRow,
  removeStoredFiles,
  type StoredFile,
  storeFiles,
} from "@/lib/uploads";
import { refreshHomeworkPages } from "../revalidate";
import { isOpen } from "../rules";
import {
  answersToStore,
  type MarkedQuestion,
  STUDENT_HOMEWORK_MESSAGES,
} from "./rules";
import {
  SUBMISSION_SHAPE,
  submissionInputFrom,
  submissionSchema,
} from "./schemas";

const M = STUDENT_HOMEWORK_MESSAGES;

type Submitted = ActionResult<{ id: number }>;

const GONE: Submitted = { ok: false, error: M.gone, code: "NOT_FOUND" };
const CLOSED: Submitted = {
  ok: false,
  error: M.deadlinePassed,
  code: "STALE",
};
const CHANGED: Submitted = { ok: false, error: M.changed, code: "STALE" };
const ALREADY: Submitted = {
  ok: false,
  error: M.alreadySubmitted,
  code: "EXISTS",
};

/** What a submission is checked and marked against. */
const SUBMIT_SELECT = {
  type: true,
  submissionDate: true,
  questions: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      question: {
        select: {
          id: true,
          type: true,
          mark: true,
          options: {
            orderBy: { sortOrder: "asc" },
            select: { id: true, isCorrect: true },
          },
        },
      },
    },
  },
} as const satisfies Prisma.HomeworkSelect;

type ForSubmit = Prisma.HomeworkGetPayload<{ select: typeof SUBMIT_SELECT }>;

function questionsOf(homework: ForSubmit): MarkedQuestion[] {
  return homework.questions.map(({ question }) => ({
    id: question.id,
    type: question.type,
    mark: question.mark,
    optionIds: question.options.map((option) => option.id),
    options: question.options,
  }));
}

/** The type and questions the student's page showed, as the form sent them. */
function matchesForm(homework: ForSubmit, data: FormData): boolean {
  const shownIds = data.getAll(SUBMISSION_SHAPE.questionIds).map(String);
  const ids = homework.questions.map(({ question }) => String(question.id));
  return (
    data.get(SUBMISSION_SHAPE.type) === homework.type &&
    shownIds.length === ids.length &&
    shownIds.every((id, index) => id === ids[index])
  );
}

export async function submitHomework(
  id: unknown,
  formData: unknown,
): Promise<Submitted> {
  const { user } = await requireRole("student");
  const homeworkId = recordIdSchema.safeParse(id);
  if (!homeworkId.success) return GONE;
  if (!(formData instanceof FormData)) {
    return { ok: false, error: M.submitFailed };
  }
  const session = await getWorkingSession();
  if (!session) return GONE;
  const classSection = await getHomeworkClassSection(user.id, session.id);
  if (!classSection) return GONE;
  // Only the student's own: their class-section, this session, Active.
  const where: Prisma.HomeworkWhereInput = {
    id: homeworkId.data,
    sessionId: session.id,
    classId: classSection.classId,
    sectionId: classSection.sectionId,
    status: "ACTIVE",
  };

  const homework = await prisma.homework.findFirst({
    where,
    select: SUBMIT_SELECT,
  });
  if (!homework) return GONE;
  if (!isOpen(toIsoDate(homework.submissionDate), todayAtSchool())) {
    return CLOSED;
  }
  // The page is out of date (the homework was edited since it opened).
  if (!matchesForm(homework, formData)) return CHANGED;

  const questions = questionsOf(homework);
  const parsed = await submissionSchema(
    homework.type,
    questions,
  ).safeParseAsync(submissionInputFrom(formData, homework.type, questions));
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? M.answerEvery,
      fieldErrors: fieldErrorsByPath(parsed.error),
    };
  }
  const values = parsed.data;
  const already = await prisma.homeworkSubmission.findFirst({
    where: { homeworkId: homeworkId.data, student: { userId: user.id } },
    select: { id: true },
  });
  if (already) return ALREADY;

  // The files in order (a Documents homework's one, else each File
  // Submission answer's), checked again by content (BR-G5).
  const files: { file: File; field: string }[] =
    homework.type === "DOCUMENTS"
      ? values.file
        ? [{ file: values.file, field: "file" }]
        : []
      : values.answers.flatMap((answer, index) =>
          answer.file
            ? [{ file: answer.file, field: `answers.${index}.file` }]
            : [],
        );
  const checked: CheckedFile[] = [];
  for (const { file, field } of files) {
    const result = await checkDocument(file, HOMEWORK_FILE_LIMIT);
    if (!result.ok) {
      return {
        ok: false,
        error: result.error,
        fieldErrors: { [field]: result.error },
      };
    }
    checked.push(result.file);
  }

  let stored: StoredFile[] = [];
  try {
    stored = await storeFiles(checked);
    const result = await prisma.$transaction(async (tx): Promise<Submitted> => {
      // Shared lock first: an editor's save waits, or has finished.
      await tx.$queryRaw`SELECT id FROM homework WHERE id = ${homeworkId.data} LOCK IN SHARE MODE`;
      const current = await tx.homework.findFirst({
        where,
        select: SUBMIT_SELECT,
      });
      if (!current) return GONE;
      if (!isOpen(toIsoDate(current.submissionDate), todayAtSchool())) {
        return CLOSED;
      }
      if (!matchesForm(current, formData)) return CHANGED;
      const student = await tx.student.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!student) return GONE;

      const plan =
        current.type === "QUIZ"
          ? answersToStore(
              questionsOf(current),
              values.answers.map((answer) => ({
                questionId: answer.questionId,
                optionIds: answer.optionIds,
                text: answer.text,
                hasFile: answer.file !== undefined,
              })),
            )
          : { answers: [], evaluatedMark: null };
      if (plan === null) return CHANGED;

      const fileIds: number[] = [];
      for (const file of stored) {
        fileIds.push(await createFileRow(tx, file, user.id));
      }
      const now = new Date();
      const submission = await tx.homeworkSubmission.create({
        data: {
          homeworkId: homeworkId.data,
          studentId: student.id,
          fileId: current.type === "DOCUMENTS" ? (fileIds[0] ?? null) : null,
          submittedAt: now,
          // A quiz of choice questions only is evaluated now.
          evaluatedMark: plan.evaluatedMark,
          evaluatedAt: plan.evaluatedMark === null ? null : now,
        },
        select: { id: true },
      });
      for (const answer of plan.answers) {
        await tx.homeworkAnswer.create({
          data: {
            submissionId: submission.id,
            questionId: answer.questionId,
            answerText: answer.answerText,
            fileId:
              answer.fileIndex === null
                ? null
                : (fileIds[answer.fileIndex] ?? null),
            mark: answer.mark,
            options: {
              create: answer.optionIds.map((questionOptionId) => ({
                questionOptionId,
              })),
            },
          },
        });
      }
      return { ok: true, data: { id: submission.id } };
    });
    if (!result.ok) {
      await removeStoredFiles(stored);
      if (result.code !== "NOT_FOUND") refreshHomeworkPages();
      return result;
    }
    refreshHomeworkPages();
    return result;
  } catch (error) {
    await removeStoredFiles(stored);
    // Submitted meanwhile (another tab): uq_submission_student refused it
    // (the only unique index these writes can meet).
    if (prismaCode(error) === "P2002") return ALREADY;
    if (prismaCode(error) === "P2003") return CHANGED;
    logActionError("submit homework", error);
    return { ok: false, error: M.submitFailed };
  }
}
