// Reads for a homework's Submissions page (admins and teachers, OQ-10; OQ-2
// through homeworkScope): the homework's summary, its students and their
// submissions, and one quiz submission's answers. Only the working
// session's homework (BR-G4). Callers check the role first.
import "server-only";
import { studentLabel } from "@/features/examination/marks-register/rules";
import { classSectionName } from "@/features/routines/class-routine/rules";
import { prisma } from "@/lib/db";
import { formatCalendarDate, formatListDateTime } from "@/lib/format";
import type { HomeworkEditorRole } from "../entities";
import { homeworkScope } from "../homework/queries";
import {
  HOMEWORK_TYPE_LABEL,
  isChoiceType,
  markLabel,
  QUESTION_TYPE_LABEL,
} from "../rules";
import { unmarkedCount } from "./rules";
import type {
  SubmissionAnswers,
  SubmissionRow,
  SubmissionsView,
} from "./schemas";

const STUDENT_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  admissionNo: true,
} as const;

type RowStudent = {
  id: number;
  firstName: string;
  lastName: string;
  admissionNo: string;
};

function byName(a: RowStudent, b: RowStudent): number {
  return (
    a.firstName.localeCompare(b.firstName) ||
    a.lastName.localeCompare(b.lastName) ||
    a.id - b.id
  );
}

/**
 * The page of one homework: null when it is not one of the working
 * session's that `role` may open. Its rows are the students who get it
 * (an Active enrollment in its class-section and session, the student
 * Active) and anyone else who submitted it, by name.
 */
export async function getSubmissionsView(
  role: HomeworkEditorRole,
  id: number,
  sessionId: number | null,
): Promise<SubmissionsView | null> {
  if (sessionId === null) return null;
  const homework = await prisma.homework.findFirst({
    where: { id, sessionId, ...homeworkScope(role) },
    select: {
      id: true,
      sessionId: true,
      classId: true,
      sectionId: true,
      type: true,
      marks: true,
      date: true,
      submissionDate: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
      subject: { select: { name: true } },
      submissions: {
        select: {
          id: true,
          submittedAt: true,
          updatedAt: true,
          evaluatedMark: true,
          file: { select: { id: true, originalName: true } },
          answers: { select: { mark: true } },
          student: { select: STUDENT_SELECT },
        },
      },
    },
  });
  if (!homework) return null;

  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      sessionId: homework.sessionId,
      classId: homework.classId,
      sectionId: homework.sectionId,
      status: "ACTIVE",
      student: { status: "ACTIVE" },
    },
    select: { student: { select: STUDENT_SELECT } },
  });
  const students = new Map<number, RowStudent>();
  for (const { student } of enrollments) students.set(student.id, student);
  for (const { student } of homework.submissions) {
    students.set(student.id, student);
  }
  const byStudent = new Map(
    homework.submissions.map((submission) => [
      submission.student.id,
      submission,
    ]),
  );

  const rows: SubmissionRow[] = [...students.values()]
    .sort(byName)
    .map((student) => {
      const submission = byStudent.get(student.id);
      return {
        studentId: student.id,
        label: studentLabel(student),
        name: `${student.firstName} ${student.lastName}`,
        submission: submission
          ? {
              id: submission.id,
              submittedAt: formatListDateTime(submission.submittedAt),
              updatedAt: submission.updatedAt.toISOString(),
              file: submission.file
                ? {
                    id: submission.file.id,
                    name: submission.file.originalName,
                  }
                : null,
              evaluatedMark:
                submission.evaluatedMark === null
                  ? null
                  : markLabel(submission.evaluatedMark),
              unmarked: unmarkedCount(submission.answers),
            }
          : null,
      };
    });

  return {
    homeworkId: homework.id,
    type: homework.type,
    typeLabel: HOMEWORK_TYPE_LABEL[homework.type],
    classSection: classSectionName(homework.class.name, homework.section.name),
    subjectName: homework.subject.name,
    marks: markLabel(homework.marks),
    date: formatCalendarDate(homework.date),
    submissionDate: formatCalendarDate(homework.submissionDate),
    submitted: homework.submissions.length,
    rows,
  };
}

/**
 * One submission of a quiz, for "View answers": each question in the
 * quiz's order with the student's answer, the correct options and the
 * answer's mark. null when the homework is not one `role` may open in the
 * working session, not a quiz, or has no such submission.
 */
export async function getSubmissionAnswers(
  role: HomeworkEditorRole,
  homeworkId: number,
  submissionId: number,
  sessionId: number,
): Promise<SubmissionAnswers | null> {
  const submission = await prisma.homeworkSubmission.findFirst({
    where: {
      id: submissionId,
      homework: {
        id: homeworkId,
        sessionId,
        type: "QUIZ",
        ...homeworkScope(role),
      },
    },
    select: {
      id: true,
      updatedAt: true,
      student: { select: STUDENT_SELECT },
      homework: {
        select: {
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
        },
      },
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
  });
  if (!submission) return null;

  const answers = new Map(
    submission.answers.map((answer) => [answer.questionId, answer]),
  );
  return {
    submissionId: submission.id,
    studentLabel: studentLabel(submission.student),
    updatedAt: submission.updatedAt.toISOString(),
    questions: submission.homework.questions.map(({ question }) => {
      const answer = answers.get(question.id);
      const chosen = new Set(
        answer?.options.map((option) => option.questionOptionId) ?? [],
      );
      return {
        id: question.id,
        text: question.questionText,
        type: question.type,
        typeLabel: QUESTION_TYPE_LABEL[question.type],
        mark: markLabel(question.mark),
        options: question.options.map((option) => ({
          id: option.id,
          text: option.optionText,
          isCorrect: option.isCorrect,
          chosen: chosen.has(option.id),
        })),
        answerText: answer?.answerText ?? null,
        file: answer?.file
          ? { id: answer.file.id, name: answer.file.originalName }
          : null,
        answerMark:
          answer?.mark === null || answer?.mark === undefined
            ? null
            : markLabel(answer.mark),
        auto: isChoiceType(question.type),
      };
    }),
  };
}
