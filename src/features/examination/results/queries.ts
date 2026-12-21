// Reads for the results (BR-E4/E5): S-09 the student's own marksheet, the
// Student Details Exam and Result tabs (A-55, T-18) and the results of a
// whole class-section (Promote Students, A-34). A student's class-sections
// are their enrollment in the session (never the URL) and the ones they left
// in it through a promotion (studentClassSections); marks entered under any
// other class-section are not counted. Computed on every load
// (buildMarksheet); nothing is stored. Callers check the role first.
import "server-only";
import {
  studentClassSections,
  type SessionClassSection,
} from "@/features/students/enrollment";
import { classSectionName } from "@/features/routines/class-routine/rules";
import { activeExamTypeChoices } from "@/features/routines/exam-routine/queries";
import { prisma } from "@/lib/db";
import type { SearchParams } from "@/lib/pagination";
import { parseRecordId } from "@/lib/record";
import { markLabel } from "../exam-assign/rules";
import { getExamPassMark } from "../settings/queries";
import {
  buildMarksheet,
  marksheetText,
  type MarksheetStatus,
  type MarksheetSummary,
  type MarksheetText,
  type ScaleBand,
  type SubjectMarks,
} from "./rules";

/** One choice of a select. */
export type Choice = { id: number; label: string };

/** A class-section of a session: where exam assigns are looked up. */
type Place = { classId: number; sectionId: number };

function samePlace(a: Place, b: Place): boolean {
  return a.classId === b.classId && a.sectionId === b.sectionId;
}

/** The active grade bands and the pass mark: the scale every result uses. */
async function gradeScale(): Promise<{
  grades: ScaleBand[];
  passMark: number;
}> {
  const [grades, passMark] = await Promise.all([
    prisma.marksGrade.findMany({
      where: { status: "ACTIVE" },
      select: { name: true, point: true, percentFrom: true, percentUpto: true },
    }),
    getExamPassMark(),
  ]);
  return { grades, passMark };
}

type Entry = {
  isAbsent: boolean;
  obtainedTotal: { toFixed(dp: number): string };
};

type AssignMarks = {
  classId: number;
  sectionId: number;
  examTypeId: number;
  examTypeName: string;
  code: string;
  name: string;
  type: SubjectMarks["type"];
  full: string;
  /** The entries of the students asked for, by student. */
  entries: Map<number, Entry>;
};

/**
 * The exam assigns of the class-sections in the session (of one exam type,
 * or all), each with the entries of `studentIds`, ordered by exam type (by
 * id) and subject code. One query, however many students and places.
 */
async function assignMarks(
  sessionId: number,
  places: readonly Place[],
  examTypeId: number | null,
  studentIds: readonly number[],
): Promise<AssignMarks[]> {
  if (places.length === 0 || studentIds.length === 0) return [];
  const assigns = await prisma.examAssign.findMany({
    where: {
      sessionId,
      OR: places.map(({ classId, sectionId }) => ({ classId, sectionId })),
      ...(examTypeId === null ? {} : { examTypeId }),
    },
    orderBy: [
      { examTypeId: "asc" },
      { subject: { code: "asc" } },
      { id: "asc" },
    ],
    select: {
      classId: true,
      sectionId: true,
      examTypeId: true,
      examType: { select: { name: true } },
      totalMark: true,
      subject: { select: { code: true, name: true, type: true } },
      marksRegister: {
        select: {
          entries: {
            where: { studentId: { in: [...studentIds] } },
            select: { studentId: true, isAbsent: true, obtainedTotal: true },
          },
        },
      },
    },
  });
  return assigns.map((assign) => ({
    classId: assign.classId,
    sectionId: assign.sectionId,
    examTypeId: assign.examTypeId,
    examTypeName: assign.examType.name,
    code: assign.subject.code,
    name: assign.subject.name,
    type: assign.subject.type,
    full: assign.totalMark.toFixed(2),
    entries: new Map(
      (assign.marksRegister?.entries ?? []).map((entry) => [
        entry.studentId,
        entry,
      ]),
    ),
  }));
}

/** One subject of a student's marksheet: the assign and their entry. */
function subjectOf(assign: AssignMarks, studentId: number): SubjectMarks {
  const entry = assign.entries.get(studentId);
  return {
    code: assign.code,
    name: assign.name,
    type: assign.type,
    full: assign.full,
    entry: !entry
      ? null
      : entry.isAbsent
        ? { absent: true }
        : { absent: false, obtained: entry.obtainedTotal.toFixed(2) },
  };
}

type ExamSubjects = {
  place: SessionClassSection;
  examTypeId: number;
  examTypeName: string;
  subjects: SubjectMarks[];
};

/**
 * One student's subjects, grouped by class-section (in the order of
 * `places`) and then by exam type (by id), each ordered by subject code.
 */
function subjectsByExam(
  assigns: readonly AssignMarks[],
  places: readonly SessionClassSection[],
  studentId: number,
): ExamSubjects[] {
  const groups: ExamSubjects[] = [];
  for (const place of places) {
    for (const assign of assigns) {
      if (!samePlace(assign, place)) continue;
      let group = groups.find(
        (g) => g.place === place && g.examTypeId === assign.examTypeId,
      );
      if (!group) {
        group = {
          place,
          examTypeId: assign.examTypeId,
          examTypeName: assign.examTypeName,
          subjects: [],
        };
        groups.push(group);
      }
      group.subjects.push(subjectOf(assign, studentId));
    }
  }
  return groups;
}

function hasEntry(group: ExamSubjects): boolean {
  return group.subjects.some((subject) => subject.entry !== null);
}

// ---------------------------------------------------------------- A-34

/** What a student's marksheet says, without the marks. */
export type ClassResult = {
  status: MarksheetStatus;
  result: MarksheetSummary["result"];
};

/**
 * The results of `studentIds` in one class-section for one exam type, as
 * their marksheets (S-09) give them: the same assigns, entries and scale,
 * read with a fixed number of queries. A student without an entry is
 * "none"; a class-section without that exam's assigns gives "none" to all.
 */
export async function classResults(
  sessionId: number,
  place: { classId: number; sectionId: number },
  examTypeId: number,
  studentIds: readonly number[],
): Promise<Map<number, ClassResult>> {
  const [assigns, scale] = await Promise.all([
    assignMarks(sessionId, [place], examTypeId, studentIds),
    gradeScale(),
  ]);
  return new Map(
    studentIds.map((studentId) => {
      const { summary } = buildMarksheet({
        subjects: assigns.map((assign) => subjectOf(assign, studentId)),
        ...scale,
      });
      return [studentId, { status: summary.status, result: summary.result }];
    }),
  );
}

// ---------------------------------------------------------------- S-09

/** The marksheet card of S-09 (only shown when the result is complete). */
export type StudentMarksheet = {
  studentName: string;
  admissionNo: string;
  roll: number;
  /** "Three (B)" */
  classSection: string;
  examTypeName: string;
  sheet: MarksheetText;
};

export type StudentMarksheetPage =
  | { enrolled: false }
  | {
      enrolled: true;
      examTypes: Choice[];
      /** The ?type= chosen, when it is one of the active exam types. */
      typeId: number | null;
      /** null until an exam type is chosen. */
      marksheet: StudentMarksheet | null;
    };

/**
 * S-09 for the signed-in student `userId`: their class-sections in the
 * session, the active exam types and, for ?type=, their marksheet. Only
 * `type` is read from the URL; any class, section or student there is
 * ignored. The marksheet is the current class-section's when the student
 * has marks there for that exam; else the latest one they left (a
 * promotion within the session) that has; else the current one (nothing
 * entered yet). Its class and roll are that class-section's.
 */
export async function loadStudentMarksheet(
  userId: string,
  sessionId: number,
  searchParams: SearchParams,
): Promise<StudentMarksheetPage> {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: { id: true, firstName: true, lastName: true, admissionNo: true },
  });
  if (!student) return { enrolled: false };
  const places = await studentClassSections(student.id, sessionId);
  const current = places.find((place) => place.current);
  if (!current) return { enrolled: false };
  const examTypes = await activeExamTypeChoices();
  const raw = searchParams.type;
  const wanted = parseRecordId(
    Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? ""),
  );
  const type = examTypes.find((choice) => choice.id === wanted) ?? null;
  if (!type)
    return { enrolled: true, examTypes, typeId: null, marksheet: null };

  const [assigns, scale] = await Promise.all([
    assignMarks(sessionId, places, type.id, [student.id]),
    gradeScale(),
  ]);
  // In `places` order: the current class-section first, then the newest left.
  const groups = subjectsByExam(assigns, places, student.id);
  const group =
    groups.find(hasEntry) ?? groups.find((g) => g.place === current) ?? null;
  const place = group?.place ?? current;
  return {
    enrolled: true,
    examTypes,
    typeId: type.id,
    marksheet: {
      studentName: `${student.firstName} ${student.lastName}`,
      admissionNo: student.admissionNo,
      roll: place.rollNo,
      classSection: classSectionName(place.className, place.sectionName),
      examTypeName: type.label,
      sheet: marksheetText(
        buildMarksheet({ subjects: group?.subjects ?? [], ...scale }),
      ),
    },
  };
}

// ---------------------------------------------------------------- Details tabs

/** A row of the Exam tab: as the Exam Assign list shows an assign. */
export type StudentExamRow = {
  id: number;
  examTypeName: string;
  classSection: string;
  subjectName: string;
  totalMark: string;
  parts: { title: string; mark: string }[];
};

/** The exam assigns of the student's class-section in the session. */
export async function studentExamAssigns(
  studentId: number,
  sessionId: number | null,
): Promise<StudentExamRow[]> {
  if (sessionId === null) return [];
  const enrollment = await prisma.studentEnrollment.findFirst({
    where: { sessionId, studentId },
    select: {
      classId: true,
      sectionId: true,
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  });
  if (!enrollment) return [];
  const assigns = await prisma.examAssign.findMany({
    where: {
      sessionId,
      classId: enrollment.classId,
      sectionId: enrollment.sectionId,
    },
    orderBy: [
      { examTypeId: "asc" },
      { subject: { name: "asc" } },
      { id: "asc" },
    ],
    select: {
      id: true,
      totalMark: true,
      examType: { select: { name: true } },
      subject: { select: { name: true } },
      parts: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { title: true, mark: true },
      },
    },
  });
  const classSection = classSectionName(
    enrollment.class.name,
    enrollment.section.name,
  );
  return assigns.map((assign) => ({
    id: assign.id,
    examTypeName: assign.examType.name,
    classSection,
    subjectName: assign.subject.name,
    totalMark: markLabel(assign.totalMark.toFixed(2)),
    parts: assign.parts.map((part) => ({
      title: part.title,
      mark: markLabel(part.mark.toFixed(2)),
    })),
  }));
}

/** One table of the Result tab: an exam of a class-section with an entry. */
export type StudentExamResult = {
  /** Unique among the tab's tables. */
  key: string;
  examTypeId: number;
  examTypeName: string;
  /**
   * null for the student's class-section now; "One (A)" for one they left
   * through a promotion within the session.
   */
  leftClassSection: string | null;
  sheet: MarksheetText;
};

/**
 * The student's results in the session, one per exam type that has at
 * least one entry for them: those of their class-section first, then those
 * of the class-sections they left in the session, newest first.
 */
export async function studentResults(
  studentId: number,
  sessionId: number | null,
): Promise<StudentExamResult[]> {
  if (sessionId === null) return [];
  const places = await studentClassSections(studentId, sessionId);
  if (places.length === 0) return [];
  const [assigns, scale] = await Promise.all([
    assignMarks(sessionId, places, null, [studentId]),
    gradeScale(),
  ]);
  return subjectsByExam(assigns, places, studentId)
    .filter(hasEntry)
    .map((group) => ({
      key: `${group.place.classId}-${group.place.sectionId}-${group.examTypeId}`,
      examTypeId: group.examTypeId,
      examTypeName: group.examTypeName,
      leftClassSection: group.place.current
        ? null
        : classSectionName(group.place.className, group.place.sectionName),
      sheet: marksheetText(
        buildMarksheet({ subjects: group.subjects, ...scale }),
      ),
    }));
}
