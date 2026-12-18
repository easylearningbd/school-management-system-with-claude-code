// Reads for the Homework pages (A-26 list, A-27 Add / Edit), shared by
// admins and teachers (OQ-10, OQ-2: teacherHomeworkScope). Session-scoped
// [S]: every read takes the working session (BR-G4). Callers check the
// role first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { formatCalendarDate, toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { teacherHomeworkScope } from "@/lib/permissions";
import { HOMEWORK_PATH, type HomeworkEditorRole } from "../entities";
import { HOMEWORK_TYPE_LABEL, markLabel, QUESTION_TYPE_LABEL } from "../rules";
import { parseHomeworkFilter, withKnownChoices } from "./filters";
import type {
  Choice,
  HomeworkForEdit,
  HomeworkFormOptions,
  HomeworkQuestionView,
  HomeworkRow,
} from "./schemas";

/** The homework `role` may open: a teacher's is narrowed here (OQ-2). */
export function homeworkScope(
  role: HomeworkEditorRole,
): Prisma.HomeworkWhereInput {
  return role === "teacher" ? teacherHomeworkScope() : {};
}

type Status = "ACTIVE" | "INACTIVE";

/** The list's filters (A-26): what this session's homework uses. */
export type HomeworkFilterOptions = {
  classes: ClassSectionChoice[];
  subjects: Choice[];
};

/**
 * The classes (each with its sections) and subjects of the working
 * session's homework, so every choice finds rows. Inactive ones are marked
 * "(Inactive)": their homework is still listed.
 */
export async function homeworkFilterOptions(
  role: HomeworkEditorRole,
  sessionId: number | null,
): Promise<HomeworkFilterOptions> {
  if (sessionId === null) return { classes: [], subjects: [] };
  const where = { sessionId, ...homeworkScope(role) };
  const [pairs, subjects] = await Promise.all([
    prisma.homework.groupBy({ by: ["classId", "sectionId"], where }),
    prisma.subject.findMany({
      where: { homeworks: { some: where } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, status: true },
    }),
  ]);
  const [classes, sections] = await Promise.all([
    prisma.schoolClass.findMany({
      where: { id: { in: [...new Set(pairs.map((pair) => pair.classId))] } },
      orderBy: { id: "asc" },
      select: { id: true, name: true, status: true },
    }),
    prisma.section.findMany({
      where: { id: { in: [...new Set(pairs.map((pair) => pair.sectionId))] } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, status: true },
    }),
  ]);
  const choice = (item: { id: number; name: string; status: Status }) => ({
    id: item.id,
    label: choiceLabel(item.name, item.status),
  });
  return {
    classes: classes.map((schoolClass) => ({
      ...choice(schoolClass),
      sections: sections
        .filter((section) =>
          pairs.some(
            (pair) =>
              pair.classId === schoolClass.id && pair.sectionId === section.id,
          ),
        )
        .map(choice),
    })),
    subjects: subjects.map(choice),
  };
}

const QUESTION_VIEW_SELECT = {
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
          select: { optionText: true, isCorrect: true },
        },
      },
    },
  },
} as const satisfies Prisma.Homework$questionsArgs;

function questionViews(
  links: {
    question: {
      id: number;
      questionText: string;
      type: keyof typeof QUESTION_TYPE_LABEL;
      mark: Prisma.Decimal;
      options: { optionText: string; isCorrect: boolean }[];
    };
  }[],
): HomeworkQuestionView[] {
  return links.map(({ question }) => ({
    id: question.id,
    text: question.questionText,
    typeLabel: QUESTION_TYPE_LABEL[question.type],
    mark: markLabel(question.mark.toFixed(2)),
    options: question.options.map((option) => ({
      text: option.optionText,
      isCorrect: option.isCorrect,
    })),
  }));
}

/**
 * One page of the working session's homework, newest date first, with
 * ?class=, ?section=, ?subject= and ?q= applied (every word in the subject,
 * class, section or description). No working session: no rows.
 */
export async function listHomework(
  role: HomeworkEditorRole,
  searchParams: SearchParams,
  sessionId: number | null,
  options: HomeworkFilterOptions,
): Promise<ListPage<HomeworkRow>> {
  const filter = withKnownChoices(parseHomeworkFilter(searchParams), options);
  const where: Prisma.HomeworkWhereInput =
    sessionId === null
      ? { id: -1 }
      : {
          sessionId,
          ...homeworkScope(role),
          ...(filter.classId === null ? {} : { classId: filter.classId }),
          ...(filter.sectionId === null ? {} : { sectionId: filter.sectionId }),
          ...(filter.subjectId === null ? {} : { subjectId: filter.subjectId }),
          // The columns' collation (utf8mb4_unicode_ci) ignores case.
          AND: filter.words.map((word) => ({
            OR: [
              { subject: { name: { contains: word } } },
              { class: { name: { contains: word } } },
              { section: { name: { contains: word } } },
              { description: { contains: word } },
            ],
          })),
        };
  return listPage(
    HOMEWORK_PATH[role],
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
          class: { select: { name: true } },
          section: { select: { name: true } },
          subject: { select: { name: true } },
          documentFile: { select: { id: true, originalName: true } },
          questions: QUESTION_VIEW_SELECT,
        },
      });
      return homework.map((item) => {
        const classSection = classSectionName(
          item.class.name,
          item.section.name,
        );
        const date = formatCalendarDate(item.date);
        return {
          id: item.id,
          type: item.type,
          typeLabel: HOMEWORK_TYPE_LABEL[item.type],
          classSection,
          subjectName: item.subject.name,
          date,
          submissionDate: formatCalendarDate(item.submissionDate),
          marks: markLabel(item.marks.toFixed(2)),
          document: item.documentFile
            ? { id: item.documentFile.id, name: item.documentFile.originalName }
            : null,
          questions:
            item.type === "QUIZ" ? questionViews(item.questions) : null,
          name: `${classSection} ${item.subject.name} ${date}`,
        };
      });
    },
  );
}

/** What a homework already uses, kept on offer on its edit page. */
type Kept = {
  classId: number;
  sectionId: number;
  subjectId: number;
  questionIds: readonly number[];
};

/**
 * The Add and Edit pages' choices:
 * - classes with an active setup and their sections (ClassSectionSelect);
 * - for each class-section, the active subjects of its active Subject
 *   Assign in the working session, by name;
 * - the active questions of active groups, oldest first, and the groups
 *   that have some, by name.
 * On the edit page what the homework uses stays offered even if it is no
 * longer active ("(Inactive)").
 */
export async function homeworkFormOptions(
  sessionId: number | null,
  kept: Kept | null = null,
): Promise<HomeworkFormOptions> {
  const [classes, assigns, keptSubject, questions] = await Promise.all([
    classSectionChoices(
      kept ? { classId: kept.classId, sectionId: kept.sectionId } : undefined,
    ),
    sessionId === null
      ? []
      : prisma.subjectAssign.findMany({
          where: { sessionId, status: "ACTIVE" },
          select: {
            classId: true,
            sectionId: true,
            items: {
              where: { subject: { status: "ACTIVE" } },
              select: { subject: { select: { id: true, name: true } } },
            },
          },
        }),
    kept
      ? prisma.subject.findUnique({
          where: { id: kept.subjectId },
          select: { id: true, name: true, status: true },
        })
      : null,
    prisma.question.findMany({
      where: {
        OR: [
          { status: "ACTIVE", questionGroup: { status: "ACTIVE" } },
          ...(kept ? [{ id: { in: [...kept.questionIds] } }] : []),
        ],
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        questionGroupId: true,
        questionText: true,
        type: true,
        mark: true,
        questionGroup: { select: { id: true, name: true, status: true } },
      },
    }),
  ]);

  const subjects: Record<string, Choice[]> = {};
  for (const assign of assigns) {
    subjects[`${assign.classId}-${assign.sectionId}`] = assign.items
      .map(({ subject }) => ({ id: subject.id, label: subject.name }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
  }
  if (kept && keptSubject) {
    const key = `${kept.classId}-${kept.sectionId}`;
    const list = subjects[key] ?? [];
    if (!list.some((subject) => subject.id === keptSubject.id)) {
      subjects[key] = [
        ...list,
        {
          id: keptSubject.id,
          label: choiceLabel(keptSubject.name, keptSubject.status),
        },
      ].sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id);
    }
  }

  const groups = new Map<number, Choice>();
  for (const { questionGroup } of questions) {
    groups.set(questionGroup.id, {
      id: questionGroup.id,
      label: choiceLabel(questionGroup.name, questionGroup.status),
    });
  }
  return {
    classes,
    subjects,
    groups: [...groups.values()].sort(
      (a, b) => a.label.localeCompare(b.label) || a.id - b.id,
    ),
    questions: questions.map((question) => ({
      id: question.id,
      groupId: question.questionGroupId,
      text: question.questionText,
      typeLabel: QUESTION_TYPE_LABEL[question.type],
      mark: markLabel(question.mark.toFixed(2)),
    })),
  };
}

/**
 * The homework an edit page opens: null when there is none with this id in
 * the working session (another session's is not found either).
 */
export async function getHomeworkForEdit(
  role: HomeworkEditorRole,
  id: number,
  sessionId: number | null,
): Promise<HomeworkForEdit | null> {
  if (sessionId === null) return null;
  const homework = await prisma.homework.findFirst({
    where: { id, sessionId, ...homeworkScope(role) },
    select: {
      id: true,
      classId: true,
      sectionId: true,
      subjectId: true,
      type: true,
      marks: true,
      status: true,
      date: true,
      submissionDate: true,
      description: true,
      documentFile: { select: { id: true, originalName: true } },
      questions: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { questionId: true },
      },
      _count: { select: { submissions: true } },
    },
  });
  if (!homework) return null;
  return {
    id: homework.id,
    classId: homework.classId,
    sectionId: homework.sectionId,
    subjectId: homework.subjectId,
    type: homework.type,
    marks: markLabel(homework.marks.toFixed(2)),
    status: homework.status,
    date: toIsoDate(homework.date),
    submissionDate: toIsoDate(homework.submissionDate),
    description: homework.description ?? "",
    document: homework.documentFile
      ? {
          id: homework.documentFile.id,
          name: homework.documentFile.originalName,
        }
      : null,
    questionIds: homework.questions.map((link) => link.questionId),
    locked: homework._count.submissions > 0,
  };
}
