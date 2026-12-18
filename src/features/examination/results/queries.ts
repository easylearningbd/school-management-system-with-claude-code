// Reads for the results (BR-E4/E5): S-09 the student's own marksheet and the
// Student Details Exam and Result tabs (A-55, T-18). The class-section is
// always the student's enrollment in the session (never the URL); marks
// entered under another class-section are not counted. Computed on every
// load (buildMarksheet); nothing is stored. Callers check the role first.
import "server-only";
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
  type MarksheetText,
  type ScaleBand,
  type SubjectMarks,
} from "./rules";

/** One choice of a select. */
export type Choice = { id: number; label: string };

type Enrollment = {
  studentId: number;
  classId: number;
  sectionId: number;
  rollNo: number;
  className: string;
  sectionName: string;
  studentName: string;
  admissionNo: string;
};

const ENROLLMENT_SELECT = {
  studentId: true,
  classId: true,
  sectionId: true,
  rollNo: true,
  class: { select: { name: true } },
  section: { select: { name: true } },
  student: { select: { firstName: true, lastName: true, admissionNo: true } },
} as const;

function enrollmentOf(row: {
  studentId: number;
  classId: number;
  sectionId: number;
  rollNo: number;
  class: { name: string };
  section: { name: string };
  student: { firstName: string; lastName: string; admissionNo: string };
}): Enrollment {
  return {
    studentId: row.studentId,
    classId: row.classId,
    sectionId: row.sectionId,
    rollNo: row.rollNo,
    className: row.class.name,
    sectionName: row.section.name,
    studentName: `${row.student.firstName} ${row.student.lastName}`,
    admissionNo: row.student.admissionNo,
  };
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

type ExamSubjects = {
  examTypeId: number;
  examTypeName: string;
  subjects: SubjectMarks[];
};

/**
 * The exam assigns of the enrollment's class-section in the session (of one
 * exam type, or all), each with this student's entry, grouped by exam type
 * (by id) and ordered by subject code.
 */
async function subjectsByExam(
  enrollment: Enrollment,
  sessionId: number,
  examTypeId: number | null,
): Promise<ExamSubjects[]> {
  const assigns = await prisma.examAssign.findMany({
    where: {
      sessionId,
      classId: enrollment.classId,
      sectionId: enrollment.sectionId,
      ...(examTypeId === null ? {} : { examTypeId }),
    },
    orderBy: [
      { examTypeId: "asc" },
      { subject: { code: "asc" } },
      { id: "asc" },
    ],
    select: {
      examTypeId: true,
      examType: { select: { name: true } },
      totalMark: true,
      subject: { select: { code: true, name: true, type: true } },
      marksRegister: {
        select: {
          entries: {
            where: { studentId: enrollment.studentId },
            select: { isAbsent: true, obtainedTotal: true },
          },
        },
      },
    },
  });
  const groups: ExamSubjects[] = [];
  for (const assign of assigns) {
    let group = groups.find((g) => g.examTypeId === assign.examTypeId);
    if (!group) {
      group = {
        examTypeId: assign.examTypeId,
        examTypeName: assign.examType.name,
        subjects: [],
      };
      groups.push(group);
    }
    const entry = assign.marksRegister?.entries[0];
    group.subjects.push({
      code: assign.subject.code,
      name: assign.subject.name,
      type: assign.subject.type,
      full: assign.totalMark.toFixed(2),
      entry: !entry
        ? null
        : entry.isAbsent
          ? { absent: true }
          : { absent: false, obtained: entry.obtainedTotal.toFixed(2) },
    });
  }
  return groups;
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
 * S-09 for the signed-in student `userId`: their enrollment in the session,
 * the active exam types and, for ?type=, their marksheet. Only `type` is
 * read from the URL; any class, section or student there is ignored.
 */
export async function loadStudentMarksheet(
  userId: string,
  sessionId: number,
  searchParams: SearchParams,
): Promise<StudentMarksheetPage> {
  const row = await prisma.studentEnrollment.findFirst({
    where: { sessionId, student: { userId } },
    select: ENROLLMENT_SELECT,
  });
  if (!row) return { enrolled: false };
  const enrollment = enrollmentOf(row);
  const examTypes = await activeExamTypeChoices();
  const raw = searchParams.type;
  const wanted = parseRecordId(
    Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? ""),
  );
  const type = examTypes.find((choice) => choice.id === wanted) ?? null;
  if (!type)
    return { enrolled: true, examTypes, typeId: null, marksheet: null };

  const [groups, scale] = await Promise.all([
    subjectsByExam(enrollment, sessionId, type.id),
    gradeScale(),
  ]);
  const subjects = groups[0]?.subjects ?? [];
  return {
    enrolled: true,
    examTypes,
    typeId: type.id,
    marksheet: {
      studentName: enrollment.studentName,
      admissionNo: enrollment.admissionNo,
      roll: enrollment.rollNo,
      classSection: classSectionName(
        enrollment.className,
        enrollment.sectionName,
      ),
      examTypeName: type.label,
      sheet: marksheetText(buildMarksheet({ subjects, ...scale })),
    },
  };
}

// ---------------------------------------------------------------- Details tabs

async function enrollmentInSession(
  studentId: number,
  sessionId: number,
): Promise<Enrollment | null> {
  const row = await prisma.studentEnrollment.findFirst({
    where: { sessionId, studentId },
    select: ENROLLMENT_SELECT,
  });
  return row ? enrollmentOf(row) : null;
}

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
  const enrollment = await enrollmentInSession(studentId, sessionId);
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
    enrollment.className,
    enrollment.sectionName,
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

/** One table of the Result tab: an exam type with at least one entry. */
export type StudentExamResult = {
  examTypeId: number;
  examTypeName: string;
  sheet: MarksheetText;
};

/**
 * The student's results in the session, one per exam type that has at
 * least one entry for them in their class-section.
 */
export async function studentResults(
  studentId: number,
  sessionId: number | null,
): Promise<StudentExamResult[]> {
  if (sessionId === null) return [];
  const enrollment = await enrollmentInSession(studentId, sessionId);
  if (!enrollment) return [];
  const [groups, scale] = await Promise.all([
    subjectsByExam(enrollment, sessionId, null),
    gradeScale(),
  ]);
  return groups
    .filter((group) => group.subjects.some((subject) => subject.entry !== null))
    .map((group) => ({
      examTypeId: group.examTypeId,
      examTypeName: group.examTypeName,
      sheet: marksheetText(
        buildMarksheet({ subjects: group.subjects, ...scale }),
      ),
    }));
}
