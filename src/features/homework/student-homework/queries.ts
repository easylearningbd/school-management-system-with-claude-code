// S-06 Student Homework: the server-only reads. The student, their class
// and section all come from the session's user (CLAUDE.md §6): the
// homework of the class-section they get homework in this session
// (getHomeworkClassSection: an ACTIVE enrollment of an ACTIVE student),
// only ACTIVE homework. A question's correct options leave the server only
// once the Submission Date has passed.
import "server-only";
import {
  getHomeworkClassSection,
  type StudentClassSection,
} from "@/features/students/enrollment";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import {
  formatCalendarDate,
  formatListDateTime,
  todayAtSchool,
  toIsoDate,
} from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { HOMEWORK_PATH } from "../entities";
import { FILTER_PARAM, parseHomeworkFilter } from "../homework/filters";
import {
  HOMEWORK_TYPE_LABEL,
  isOpen,
  markLabel,
  QUESTION_TYPE_LABEL,
} from "../rules";
import { showsCorrectAnswers, submissionState } from "./rules";
import type {
  StudentAnswerView,
  StudentHomeworkDetail,
  StudentHomeworkRow,
} from "./schemas";

/** The class-section the student gets homework in (null: none). */
export function studentHomeworkClassSection(
  userId: string,
  sessionId: number,
): Promise<StudentClassSection | null> {
  return getHomeworkClassSection(userId, sessionId);
}

/** What the student sees: the ACTIVE homework of their class-section. */
function visibleWhere(
  sessionId: number,
  classSection: StudentClassSection,
): Prisma.HomeworkWhereInput {
  return {
    sessionId,
    classId: classSection.classId,
    sectionId: classSection.sectionId,
    status: "ACTIVE",
  };
}

function mark(value: Prisma.Decimal): string {
  return markLabel(value.toFixed(2));
}

export type SubjectChoice = { id: number; label: string };

/**
 * "Select Subject": the student's own subjects (the active Subject Assign
 * of their class-section) and any subject they have homework in, by name.
 */
export async function studentHomeworkSubjects(
  sessionId: number,
  classSection: StudentClassSection,
): Promise<SubjectChoice[]> {
  const subjects = await prisma.subject.findMany({
    where: {
      OR: [
        {
          status: "ACTIVE",
          assignItems: {
            some: {
              subjectAssign: {
                sessionId,
                ...classSection,
                status: "ACTIVE",
              },
            },
          },
        },
        { homeworks: { some: visibleWhere(sessionId, classSection) } },
      ],
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
  return subjects.map((subject) => ({ id: subject.id, label: subject.name }));
}

/** The ?subject= of the list, when it is one of the choices. */
export function chosenSubject(
  searchParams: SearchParams,
  subjects: readonly SubjectChoice[],
): number | null {
  const { subjectId } = parseHomeworkFilter({
    [FILTER_PARAM.subject]: searchParams[FILTER_PARAM.subject],
  });
  return subjects.some((subject) => subject.id === subjectId)
    ? subjectId
    : null;
}

/**
 * One page of the student's homework (10 by default), newest date first,
 * with their own submission's state, and ?subject= applied.
 */
export async function listStudentHomework(
  userId: string,
  sessionId: number,
  classSection: StudentClassSection,
  searchParams: SearchParams,
  subjectId: number | null,
): Promise<ListPage<StudentHomeworkRow>> {
  const where: Prisma.HomeworkWhereInput = {
    ...visibleWhere(sessionId, classSection),
    ...(subjectId === null ? {} : { subjectId }),
  };
  const today = todayAtSchool();
  return listPage(
    HOMEWORK_PATH.student,
    searchParams,
    () => prisma.homework.count({ where }),
    async ({ skip, take }) => {
      const homework = await prisma.homework.findMany({
        where,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip,
        take,
        select: {
          id: true,
          type: true,
          date: true,
          submissionDate: true,
          marks: true,
          subject: { select: { name: true } },
          documentFile: { select: { id: true, originalName: true } },
          submissions: {
            where: { student: { userId } },
            select: { evaluatedMark: true },
          },
        },
      });
      return homework.map((item) => {
        const submission = item.submissions[0] ?? null;
        const date = formatCalendarDate(item.date);
        return {
          id: item.id,
          type: item.type,
          typeLabel: HOMEWORK_TYPE_LABEL[item.type],
          subjectName: item.subject.name,
          date,
          submissionDate: formatCalendarDate(item.submissionDate),
          marks: mark(item.marks),
          document: item.documentFile
            ? { id: item.documentFile.id, name: item.documentFile.originalName }
            : null,
          state: submissionState(
            submission !== null,
            isOpen(toIsoDate(item.submissionDate), today),
          ),
          evaluatedMarks:
            submission?.evaluatedMark != null
              ? mark(submission.evaluatedMark)
              : null,
          name: `${item.subject.name} ${date}`,
        };
      });
    },
  );
}

/**
 * One homework of the student, with its questions and their own
 * submission; null when it isn't one they see (another class's, an
 * inactive or an unknown one).
 */
export async function getStudentHomework(
  userId: string,
  sessionId: number,
  classSection: StudentClassSection,
  id: number,
): Promise<StudentHomeworkDetail | null> {
  const homework = await prisma.homework.findFirst({
    where: { id, ...visibleWhere(sessionId, classSection) },
    select: {
      id: true,
      type: true,
      date: true,
      submissionDate: true,
      marks: true,
      description: true,
      subject: { select: { name: true } },
      documentFile: { select: { id: true, originalName: true } },
      questions: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: {
          question: {
            select: {
              id: true,
              questionText: true,
              type: true,
              mark: true,
              options: {
                orderBy: { sortOrder: "asc" },
                select: { id: true, optionText: true, isCorrect: true },
              },
            },
          },
        },
      },
      submissions: {
        where: { student: { userId } },
        select: {
          submittedAt: true,
          evaluatedMark: true,
          file: { select: { id: true, originalName: true } },
          answers: {
            select: {
              questionId: true,
              answerText: true,
              mark: true,
              file: { select: { id: true, originalName: true } },
              options: { select: { questionOptionId: true } },
            },
          },
        },
      },
    },
  });
  if (!homework) return null;

  const submissionDate = toIsoDate(homework.submissionDate);
  const today = todayAtSchool();
  const showCorrect = showsCorrectAnswers(submissionDate, today);
  const submission = homework.submissions[0] ?? null;
  const date = formatCalendarDate(homework.date);
  const answers: Record<number, StudentAnswerView> = {};
  for (const answer of submission?.answers ?? []) {
    answers[answer.questionId] = {
      optionIds: answer.options.map((option) => option.questionOptionId),
      text: answer.answerText,
      file: answer.file
        ? { id: answer.file.id, name: answer.file.originalName }
        : null,
      mark: answer.mark === null ? null : mark(answer.mark),
    };
  }
  return {
    id: homework.id,
    type: homework.type,
    typeLabel: HOMEWORK_TYPE_LABEL[homework.type],
    subjectName: homework.subject.name,
    date,
    submissionDate: formatCalendarDate(homework.submissionDate),
    marks: mark(homework.marks),
    document: homework.documentFile
      ? {
          id: homework.documentFile.id,
          name: homework.documentFile.originalName,
        }
      : null,
    state: submissionState(submission !== null, isOpen(submissionDate, today)),
    name: `${homework.subject.name} ${date}`,
    description: homework.description,
    questions: homework.questions.map(({ question }) => ({
      id: question.id,
      text: question.questionText,
      type: question.type,
      typeLabel: QUESTION_TYPE_LABEL[question.type],
      mark: mark(question.mark),
      options: question.options.map((option) => ({
        id: option.id,
        text: option.optionText,
        isCorrect: showCorrect ? option.isCorrect : null,
      })),
    })),
    submission: submission
      ? {
          submittedAt: formatListDateTime(submission.submittedAt),
          evaluatedMarks:
            submission.evaluatedMark === null
              ? null
              : mark(submission.evaluatedMark),
          file: submission.file
            ? { id: submission.file.id, name: submission.file.originalName }
            : null,
          answers,
        }
      : null,
  };
}
