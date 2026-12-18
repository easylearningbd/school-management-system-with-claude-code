// Reads for the Marks Register pages (A-23/A-24, T-08/T-09) and actions.
// Session-scoped [S]: every read takes the working session (BR-G4). Callers
// check the role first; a teacher's reads go through teacherMarksScope()
// (OQ-2). The grid lists the students with an ACTIVE enrollment in the
// assign's class-section in the session whose student record is ACTIVE, by
// first then last name; an edit adds the students who have an entry but are
// no longer there, marked "(Not in class)".
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { teacherMarksScope } from "@/lib/permissions";
import { markLabel } from "../exam-assign/rules";
import { MARKS_REGISTER_PATH, type MarksEditorRole } from "../entities";
import {
  parseMarksRegisterFilter,
  studentLabel,
  withKnownChoices,
  type MarksRegisterFilter,
} from "./rules";

type Db = Prisma.TransactionClient | typeof prisma;

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** The exam assigns a role may enter marks for: every one for an admin. */
export function assignScope(
  role: MarksEditorRole,
): Prisma.ExamAssignWhereInput {
  return role === "teacher" ? teacherMarksScope() : {};
}

// ---------------------------------------------------------------- The grid

/** A part of the assign's distribution: "Written", "70.00" (its maximum). */
export type GridPartInfo = { id: number; title: string; mark: string };

/** One student's row: their marks in the parts' order, "" for none. */
export type GridRowInfo = {
  studentId: number;
  /** "Adolfo Lawson" */
  name: string;
  /** "Adolfo Lawson - (2023316)" */
  label: string;
  /** Has an entry but is no longer actively in the class-section. */
  notInClass: boolean;
  absent: boolean;
  marks: string[];
};

/** What the Add page loads once the four choices are made, and Edit opens. */
export type MarksGrid = {
  examAssignId: number;
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
  /** "100" or "33.50": the full mark. */
  totalMark: string;
  parts: GridPartInfo[];
  rows: GridRowInfo[];
};

export const ASSIGN_SELECT = {
  id: true,
  sessionId: true,
  classId: true,
  sectionId: true,
  examTypeId: true,
  totalMark: true,
  examType: { select: { name: true } },
  class: { select: { name: true } },
  section: { select: { name: true } },
  subject: { select: { name: true } },
  parts: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true, title: true, mark: true },
  },
} as const satisfies Prisma.ExamAssignSelect;

export type AssignForGrid = Prisma.ExamAssignGetPayload<{
  select: typeof ASSIGN_SELECT;
}>;

const STUDENT_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  admissionNo: true,
} as const;

type GridStudent = Prisma.StudentGetPayload<{ select: typeof STUDENT_SELECT }>;

function byName(a: GridStudent, b: GridStudent): number {
  return (
    a.firstName.localeCompare(b.firstName) ||
    a.lastName.localeCompare(b.lastName) ||
    a.id - b.id
  );
}

/** The students actively in the assign's class-section this session, by name. */
export async function classStudents(
  db: Db,
  assign: { sessionId: number; classId: number; sectionId: number },
): Promise<GridStudent[]> {
  const enrollments = await db.studentEnrollment.findMany({
    where: {
      sessionId: assign.sessionId,
      classId: assign.classId,
      sectionId: assign.sectionId,
      status: "ACTIVE",
      student: { status: "ACTIVE" },
    },
    select: { student: { select: STUDENT_SELECT } },
  });
  return enrollments.map((enrollment) => enrollment.student).sort(byName);
}

/** A saved entry as the grid and the view need it. */
export type SavedEntry = {
  studentId: number;
  isAbsent: boolean;
  obtainedTotal: Prisma.Decimal;
  parts: { examAssignPartId: number; mark: Prisma.Decimal }[];
  student: GridStudent;
};

export const ENTRY_SELECT = {
  studentId: true,
  isAbsent: true,
  obtainedTotal: true,
  parts: { select: { examAssignPartId: true, mark: true } },
  student: { select: STUDENT_SELECT },
} as const satisfies Prisma.MarksRegisterEntrySelect;

/**
 * The grid of `assign`: its class's students (and, on edit, those with an
 * entry who are no longer there), each with their saved marks.
 */
export function gridOf(
  assign: AssignForGrid,
  inClass: readonly GridStudent[],
  entries: readonly SavedEntry[],
): MarksGrid {
  const inClassIds = new Set(inClass.map((student) => student.id));
  const others = entries
    .filter((entry) => !inClassIds.has(entry.studentId))
    .map((entry) => entry.student);
  const entryOf = new Map(entries.map((entry) => [entry.studentId, entry]));
  const students = [...inClass, ...others].sort(byName);
  return {
    examAssignId: assign.id,
    examTypeName: assign.examType.name,
    className: assign.class.name,
    sectionName: assign.section.name,
    subjectName: assign.subject.name,
    totalMark: markLabel(assign.totalMark.toFixed(2)),
    parts: assign.parts.map((part) => ({
      id: part.id,
      title: part.title,
      mark: part.mark.toFixed(2),
    })),
    rows: students.map((student) => {
      const entry = entryOf.get(student.id);
      const markOf = new Map(
        (entry?.parts ?? []).map((part) => [part.examAssignPartId, part.mark]),
      );
      return {
        studentId: student.id,
        name: `${student.firstName} ${student.lastName}`,
        label: studentLabel(student),
        notInClass: !inClassIds.has(student.id),
        absent: entry?.isAbsent ?? false,
        marks: assign.parts.map((part) => {
          const mark = markOf.get(part.id);
          return mark === undefined ? "" : markLabel(mark.toFixed(2));
        }),
      };
    }),
  };
}

// ---------------------------------------------------------------- Pages

/** The Add page's classes: those with an active Class Setup, with their sections. */
export function marksRegisterFormOptions(): Promise<ClassSectionChoice[]> {
  return classSectionChoices();
}

/** The Edit page's register: its grid, and the updated_at the save must match. */
export type MarksRegisterForEdit = {
  id: number;
  /** ISO time: the edit check (a newer save refuses this one). */
  updatedAt: string;
  grid: MarksGrid;
};

/** Null for a register that isn't there, is another session's or out of scope. */
export async function getMarksRegisterForEdit(
  role: MarksEditorRole,
  sessionId: number | null,
  id: number,
): Promise<MarksRegisterForEdit | null> {
  if (sessionId === null) return null;
  const register = await prisma.marksRegister.findFirst({
    where: { id, sessionId, examAssign: assignScope(role) },
    select: {
      id: true,
      updatedAt: true,
      examAssign: { select: ASSIGN_SELECT },
      entries: { select: ENTRY_SELECT },
    },
  });
  if (!register) return null;
  const inClass = await classStudents(prisma, register.examAssign);
  return {
    id: register.id,
    updatedAt: register.updatedAt.toISOString(),
    grid: gridOf(register.examAssign, inClass, register.entries),
  };
}

// ---------------------------------------------------------------- The list

/** A row of the list (A-23). */
export type MarksRegisterRow = {
  id: number;
  examTypeName: string;
  className: string;
  sectionName: string;
  subjectName: string;
};

/** The list's filters: what this session's registers use. */
export type MarksRegisterFilterOptions = {
  classes: ClassSectionChoice[];
  examTypes: Choice[];
  subjects: Choice[];
};

type Status = "ACTIVE" | "INACTIVE";

/**
 * The classes (each with its sections), exam types and subjects of the
 * working session's registers, so every choice finds rows. Inactive ones
 * are marked "(Inactive)": their registers are still listed.
 */
export async function marksRegisterFilterOptions(
  role: MarksEditorRole,
  sessionId: number | null,
): Promise<MarksRegisterFilterOptions> {
  if (sessionId === null) return { classes: [], examTypes: [], subjects: [] };
  const assigns = await prisma.examAssign.findMany({
    where: {
      sessionId,
      ...assignScope(role),
      marksRegister: { isNot: null },
    },
    select: {
      class: { select: { id: true, name: true, status: true } },
      section: { select: { id: true, name: true, status: true } },
      examType: { select: { id: true, name: true, status: true } },
      subject: { select: { id: true, name: true, status: true } },
    },
  });
  const choice = (item: { id: number; name: string; status: Status }) => ({
    id: item.id,
    label: choiceLabel(item.name, item.status),
  });
  const unique = <T extends { id: number }>(items: T[]): T[] => [
    ...new Map(items.map((item) => [item.id, item])).values(),
  ];
  const byLabel = (a: Choice, b: Choice) =>
    a.label.localeCompare(b.label) || a.id - b.id;
  const classes = unique(assigns.map((assign) => assign.class)).sort(
    (a, b) => a.id - b.id,
  );
  return {
    classes: classes.map((schoolClass) => ({
      ...choice(schoolClass),
      sections: unique(
        assigns
          .filter((assign) => assign.class.id === schoolClass.id)
          .map((assign) => assign.section),
      )
        .map(choice)
        .sort(byLabel),
    })),
    examTypes: unique(assigns.map((assign) => assign.examType))
      .sort((a, b) => a.id - b.id)
      .map(choice),
    subjects: unique(assigns.map((assign) => assign.subject))
      .map(choice)
      .sort(byLabel),
  };
}

/**
 * One page of the list, newest first, with ?class=, ?section=, ?type=,
 * ?subject= and ?q= applied (a filter its select doesn't offer is ignored).
 * No working session: no rows.
 */
export async function listMarksRegisters(
  role: MarksEditorRole,
  searchParams: SearchParams,
  sessionId: number | null,
  options: MarksRegisterFilterOptions,
): Promise<ListPage<MarksRegisterRow>> {
  const filter = withKnownChoices(
    parseMarksRegisterFilter(searchParams),
    options,
  );
  const where: Prisma.MarksRegisterWhereInput =
    sessionId === null ? { id: -1 } : listWhere(role, sessionId, filter);
  return listPage(
    MARKS_REGISTER_PATH[role],
    searchParams,
    () => prisma.marksRegister.count({ where }),
    async ({ skip, take }) => {
      const registers = await prisma.marksRegister.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          examAssign: {
            select: {
              examType: { select: { name: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
              subject: { select: { name: true } },
            },
          },
        },
      });
      return registers.map(({ id, examAssign }) => ({
        id,
        examTypeName: examAssign.examType.name,
        className: examAssign.class.name,
        sectionName: examAssign.section.name,
        subjectName: examAssign.subject.name,
      }));
    },
  );
}

/**
 * The working session's registers in the chosen class, section, exam type
 * and subject, matching every word of the keyword in the exam type, class,
 * section or subject name (the collation ignores case).
 */
function listWhere(
  role: MarksEditorRole,
  sessionId: number,
  { classId, sectionId, examTypeId, subjectId, words }: MarksRegisterFilter,
): Prisma.MarksRegisterWhereInput {
  return {
    sessionId,
    examAssign: {
      ...assignScope(role),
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
        ],
      })),
    },
  };
}
