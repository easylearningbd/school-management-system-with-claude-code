// Reads for A-34 Promote Students and the Promotion History of Student
// Details (A-55, T-18). Callers check the role first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { classResults } from "@/features/examination/results/queries";
import { classSectionName } from "@/features/routines/class-routine/rules";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { fullName } from "../students/rules";
import {
  type ClassSectionPair,
  nextSessionName,
  placeLabel,
  PROMOTION_EXAM,
  promotionResultOf,
  type PromotionResultValue,
  promotionSessionLabel,
  type PromoteTarget,
  sessionChoiceLabel,
  sessionInactive,
  targetHint,
} from "./rules";
import type { PromoteSearch } from "./schemas";

type Db = Prisma.TransactionClient;

/** The working session, as the top bar knows it. */
export type PromoteSession = { id: number; name: string; isCurrent: boolean };

/** The session after the working one, whether or not it exists yet. */
export type NextSession = {
  name: string;
  /** null until a promotion adds it. */
  id: number | null;
  isCurrent: boolean;
  active: boolean;
};

export type PromoteSessionChoice = {
  value: PromoteTarget;
  label: string;
  hint: string | null;
  /** Why Search refuses it (an inactive next session). */
  error: string | null;
};

export type PromoteOptions = {
  /** Both pairs: the classes with an active Class Setup, with its sections. */
  classes: ClassSectionChoice[];
  sessions: PromoteSessionChoice[];
  next: NextSession | null;
};

/**
 * What the Search card offers: the class-sections of an active Class Setup
 * (BR-A1) for both pairs, and the two sessions. NEXT only when the working
 * session's name is a year ("2026" → "2027").
 */
export async function promoteOptions(
  working: PromoteSession,
): Promise<PromoteOptions> {
  const nextName = nextSessionName(working.name);
  const [classes, nextRow] = await Promise.all([
    classSectionChoices(),
    nextName === null
      ? null
      : prisma.academicSession.findUnique({
          where: { name: nextName },
          select: { id: true, isCurrent: true, status: true },
        }),
  ]);
  const next: NextSession | null =
    nextName === null
      ? null
      : {
          name: nextName,
          id: nextRow?.id ?? null,
          isCurrent: nextRow?.isCurrent ?? false,
          active: nextRow === null || nextRow.status === "ACTIVE",
        };
  const sessions: PromoteSessionChoice[] = [
    {
      value: "SAME",
      label: sessionChoiceLabel(working),
      hint: targetHint("SAME", null),
      error: null,
    },
  ];
  if (next) {
    sessions.push({
      value: "NEXT",
      label: next.name,
      hint: targetHint("NEXT", next),
      error: next.active ? null : sessionInactive(next.name),
    });
  }
  return { classes, sessions, next };
}

/** "One (A)" for each pair, by class and section id. */
export async function pairLabels(
  db: Db,
  pairs: readonly ClassSectionPair[],
): Promise<{ className: string; sectionName: string; label: string }[]> {
  const [classes, sections] = await Promise.all([
    db.schoolClass.findMany({
      where: { id: { in: pairs.map((pair) => pair.classId) } },
      select: { id: true, name: true },
    }),
    db.section.findMany({
      where: { id: { in: pairs.map((pair) => pair.sectionId) } },
      select: { id: true, name: true },
    }),
  ]);
  return pairs.map((pair) => {
    const className = classes.find((c) => c.id === pair.classId)?.name ?? "";
    const sectionName =
      sections.find((s) => s.id === pair.sectionId)?.name ?? "";
    return {
      className,
      sectionName,
      label: classSectionName(className, sectionName),
    };
  });
}

/**
 * The Final Exam's answer for each student of the from class-section in the
 * session (promotionResultOf): Pending for all without a Final Exam. The
 * list shows it; promoteStudents saves it, read again on the server.
 */
export async function promotionResults(
  sessionId: number,
  from: ClassSectionPair,
  studentIds: readonly number[],
): Promise<Map<number, PromotionResultValue>> {
  const exam = await prisma.examType.findUnique({
    where: { name: PROMOTION_EXAM },
    select: { id: true },
  });
  const results =
    exam === null || studentIds.length === 0
      ? new Map()
      : await classResults(sessionId, from, exam.id, studentIds);
  return new Map(
    studentIds.map((id) => {
      const result = results.get(id);
      return [id, result ? promotionResultOf(result) : "PENDING"];
    }),
  );
}

/** A row of the Promote List. */
export type PromoteRow = {
  /** The student's id. */
  id: number;
  admissionNo: string;
  name: string;
  imageFileId: number | null;
  guardianName: string;
  /** The guardian's mobile number. */
  guardianPhone: string;
  result: PromotionResultValue;
  /** The roll in the from class-section, the row's starting roll. */
  rollNo: number;
};

export type PromoteListData = {
  rows: PromoteRow[];
  /** NEXT: the students left out, as they already have a class there. */
  skipped: number;
  /** "One (A)" */
  fromLabel: string;
  /** "Two (B)" */
  toLabel: string;
};

/**
 * The Promote List: the Active students with an Active enrollment in the
 * from class-section of the session, by roll. For NEXT, those who already
 * have an enrollment in the next session are left out and counted.
 */
export async function promoteList(
  sessionId: number,
  search: PromoteSearch,
  next: NextSession | null,
): Promise<PromoteListData> {
  const from = { classId: search.fromClassId, sectionId: search.fromSectionId };
  const to = { classId: search.toClassId, sectionId: search.toSectionId };
  const nextId = search.target === "NEXT" ? (next?.id ?? null) : null;
  const enrolled = {
    sessionId,
    ...from,
    status: "ACTIVE",
  } satisfies Prisma.StudentEnrollmentWhereInput;
  const [enrollments, skipped, labels] = await Promise.all([
    prisma.studentEnrollment.findMany({
      where: {
        ...enrolled,
        student: {
          status: "ACTIVE",
          ...(nextId === null
            ? {}
            : { enrollments: { none: { sessionId: nextId } } }),
        },
      },
      orderBy: [{ rollNo: "asc" }, { studentId: "asc" }],
      select: {
        studentId: true,
        rollNo: true,
        student: {
          select: {
            admissionNo: true,
            firstName: true,
            lastName: true,
            imageFileId: true,
            guardian: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    nextId === null
      ? 0
      : prisma.studentEnrollment.count({
          where: {
            ...enrolled,
            student: {
              status: "ACTIVE",
              enrollments: { some: { sessionId: nextId } },
            },
          },
        }),
    pairLabels(prisma, [from, to]),
  ]);
  const results = await promotionResults(
    sessionId,
    from,
    enrollments.map((enrollment) => enrollment.studentId),
  );
  return {
    rows: enrollments.map(({ studentId, rollNo, student }) => ({
      id: studentId,
      admissionNo: student.admissionNo,
      name: fullName(student),
      imageFileId: student.imageFileId,
      guardianName: student.guardian.name,
      guardianPhone: student.guardian.phone,
      result: results.get(studentId) ?? "PENDING",
      rollNo,
    })),
    skipped,
    fromLabel: labels[0]?.label ?? "",
    toLabel: labels[1]?.label ?? "",
  };
}

/** A row of the Promotion History card. */
export type PromotionHistoryRow = {
  id: number;
  /** "22 Dec 2026", in school time. */
  date: string;
  /** "One (A), Roll 5" */
  from: string;
  /** "Two (B), Roll 3" */
  to: string;
  /** "2026", or "2026 → 2027" */
  session: string;
  result: PromotionResultValue;
};

/** Every promotion of the student, newest first, in every session. */
export async function promotionHistory(
  studentId: number,
): Promise<PromotionHistoryRow[]> {
  const rows = await prisma.studentPromotion.findMany({
    where: { studentId },
    orderBy: [{ promotedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      promotedAt: true,
      fromRollNo: true,
      toRollNo: true,
      result: true,
      fromSession: { select: { name: true } },
      toSession: { select: { name: true } },
      fromClass: { select: { name: true } },
      fromSection: { select: { name: true } },
      toClass: { select: { name: true } },
      toSection: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    date: formatDate(row.promotedAt),
    from: placeLabel(row.fromClass.name, row.fromSection.name, row.fromRollNo),
    to: placeLabel(row.toClass.name, row.toSection.name, row.toRollNo),
    session: promotionSessionLabel(row.fromSession.name, row.toSession.name),
    result: row.result,
  }));
}
