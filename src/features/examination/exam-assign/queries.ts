// Reads for the Exam Assign pages (A-21 list, A-22 Add / Edit). Session-
// scoped [S]: every read takes the working session (BR-G4). Callers check
// the role (admin) first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { EXAMINATION_PATH } from "../entities";
import {
  markLabel,
  parseExamAssignFilter,
  withKnownChoices,
  type ExamAssignFilter,
} from "./rules";

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** A mark row: "Written", "70" (or "33.50"). */
export type PartRow = { title: string; mark: string };

/** A row of the list (A-21). */
export type ExamAssignRow = {
  id: number;
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
  /** "100" or "33.50" */
  totalMark: string;
  parts: PartRow[];
};

/** The Add page's choices: active exam types; classes with an active setup. */
export type ExamAssignFormOptions = {
  examTypes: Choice[];
  classes: ClassSectionChoice[];
};

export async function examAssignFormOptions(): Promise<ExamAssignFormOptions> {
  const [examTypes, classes] = await Promise.all([
    prisma.examType.findMany({
      where: { status: "ACTIVE" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
    classSectionChoices(),
  ]);
  return {
    examTypes: examTypes.map((type) => ({ id: type.id, label: type.name })),
    classes,
  };
}

/** A saved assign as the Edit page shows it: the choices locked, the rows editable. */
export type ExamAssignForEdit = {
  id: number;
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
  parts: PartRow[];
  /** It has a marks register (A-24): the distribution is read-only. */
  locked: boolean;
};

/** Null for an assign that isn't there or is another session's. */
export async function getExamAssignForEdit(
  id: number,
  sessionId: number | null,
): Promise<ExamAssignForEdit | null> {
  if (sessionId === null) return null;
  const assign = await prisma.examAssign.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      ...NAMES_SELECT,
      parts: PARTS_SELECT,
      marksRegister: { select: { id: true } },
    },
  });
  if (!assign) return null;
  return {
    id: assign.id,
    ...namesOf(assign),
    parts: partRows(assign.parts),
    locked: assign.marksRegister !== null,
  };
}

/** The list's filters (A-21): what this session's assigns use. */
export type ExamAssignFilterOptions = {
  classes: ClassSectionChoice[];
  examTypes: Choice[];
  subjects: Choice[];
};

/**
 * The classes (each with its sections), exam types and subjects of the
 * working session's assigns, so every choice finds rows. Inactive ones are
 * marked "(Inactive)": their assigns are still listed.
 */
export async function examAssignFilterOptions(
  sessionId: number | null,
): Promise<ExamAssignFilterOptions> {
  if (sessionId === null) return { classes: [], examTypes: [], subjects: [] };
  const used = { examAssigns: { some: { sessionId } } };
  const [pairs, examTypes, subjects] = await Promise.all([
    prisma.examAssign.groupBy({
      by: ["classId", "sectionId"],
      where: { sessionId },
    }),
    prisma.examType.findMany({
      where: used,
      orderBy: { id: "asc" },
      select: { id: true, name: true, status: true },
    }),
    prisma.subject.findMany({
      where: used,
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
    examTypes: examTypes.map(choice),
    subjects: subjects.map(choice),
  };
}

/**
 * One page of the list, newest first, with ?class=, ?section=, ?type=,
 * ?subject= and ?q= applied; a filter its select doesn't offer is ignored.
 * No working session: no rows.
 */
export async function listExamAssigns(
  searchParams: SearchParams,
  sessionId: number | null,
  options: ExamAssignFilterOptions,
): Promise<ListPage<ExamAssignRow>> {
  const filter = withKnownChoices(parseExamAssignFilter(searchParams), options);
  const where: Prisma.ExamAssignWhereInput =
    sessionId === null ? { id: -1 } : listWhere(sessionId, filter);
  return listPage(
    EXAMINATION_PATH.examAssign,
    searchParams,
    () => prisma.examAssign.count({ where }),
    async ({ skip, take }) => {
      const assigns = await prisma.examAssign.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          totalMark: true,
          ...NAMES_SELECT,
          parts: PARTS_SELECT,
        },
      });
      return assigns.map((assign) => ({
        id: assign.id,
        ...namesOf(assign),
        totalMark: markLabel(assign.totalMark.toFixed(2)),
        parts: partRows(assign.parts),
      }));
    },
  );
}

/**
 * The working session's assigns in the chosen class, section, exam type
 * and subject, matching every word of the keyword in the exam type, class,
 * section or subject name or a part title. The columns' collation
 * (utf8mb4_unicode_ci) ignores case.
 */
function listWhere(
  sessionId: number,
  { classId, sectionId, examTypeId, subjectId, words }: ExamAssignFilter,
): Prisma.ExamAssignWhereInput {
  return {
    sessionId,
    ...(classId === null ? {} : { classId }),
    ...(sectionId === null ? {} : { sectionId }),
    ...(examTypeId === null ? {} : { examTypeId }),
    ...(subjectId === null ? {} : { subjectId }),
    AND: words.map((word) => ({
      OR: [
        { examType: { name: { contains: word } } },
        { class: { name: { contains: word } } },
        { section: { name: { contains: word } } },
        { subject: { name: { contains: word } } },
        { parts: { some: { title: { contains: word } } } },
      ],
    })),
  };
}

type Status = "ACTIVE" | "INACTIVE";

const NAME = { select: { name: true } } as const;
const NAMES_SELECT = {
  examType: NAME,
  class: NAME,
  section: NAME,
  subject: NAME,
} as const;
const PARTS_SELECT = {
  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  select: { title: true, mark: true },
} as const satisfies Prisma.ExamAssign$partsArgs;

function namesOf(assign: {
  examType: { name: string };
  class: { name: string };
  section: { name: string };
  subject: { name: string };
}) {
  return {
    examTypeName: assign.examType.name,
    className: assign.class.name,
    sectionName: assign.section.name,
    subjectName: assign.subject.name,
  };
}

/** The parts in their saved order; marks as text, for the browser's Decimal. */
function partRows(
  parts: readonly { title: string; mark: Prisma.Decimal }[],
): PartRow[] {
  return parts.map((part) => ({
    title: part.title,
    mark: markLabel(part.mark.toFixed(2)),
  }));
}
