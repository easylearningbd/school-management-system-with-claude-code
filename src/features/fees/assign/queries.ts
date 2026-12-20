// Reads for Fees Assign (admin). Callers check the role first. Fees assigns
// are session-scoped [S]: every read takes the working session's id, and
// with no session there is nothing to show.
import "server-only";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { classSectionName } from "@/features/routines/class-routine/rules";
import { fullName } from "@/features/students/students/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { centsOf, centsToText } from "@/lib/money";
import { FEES_PATH } from "../entities";
import { NO_VALUE } from "../rules";
import { feesAssignSearchText, genderLabel, NOT_SET } from "./rules";
import type {
  AssignChoice,
  AssignFee,
  AssignStudent,
  ExistingAssign,
  FeesAssignForEdit,
  FeesAssignRow,
  FeesAssignViewRow,
} from "./schemas";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";

type Db = Prisma.TransactionClient | typeof prisma;

// No session yet: an id no row has, so the list is simply empty.
const NO_SESSION = -1;

function listWhere(
  sessionId: number | null,
  keyword: string,
): Prisma.FeesAssignWhereInput {
  return {
    sessionId: sessionId ?? NO_SESSION,
    // The keyword is in the group's or the class's name (utf8mb4_unicode_ci
    // ignores case).
    ...(keyword === ""
      ? {}
      : {
          OR: [
            { feesGroup: { name: { contains: keyword } } },
            { class: { name: { contains: keyword } } },
          ],
        }),
  };
}

/** How many students have fees in each of the assigns. */
async function studentCounts(ids: number[]): Promise<Map<number, number>> {
  const pairs = await prisma.studentFee.findMany({
    where: { feesAssignId: { in: ids } },
    select: { feesAssignId: true, studentId: true },
    distinct: ["feesAssignId", "studentId"],
  });
  const counts = new Map<number, number>();
  for (const pair of pairs) {
    counts.set(pair.feesAssignId, (counts.get(pair.feesAssignId) ?? 0) + 1);
  }
  return counts;
}

/** One page of the working session's fees assigns, newest first, with ?q=. */
export function listFeesAssigns(
  sessionId: number | null,
  searchParams: SearchParams,
): Promise<ListPage<FeesAssignRow>> {
  const where = listWhere(sessionId, feesAssignSearchText(searchParams));
  return listPage(
    FEES_PATH.assign,
    searchParams,
    () => prisma.feesAssign.count({ where }),
    async ({ skip, take }) => {
      const assigns = await prisma.feesAssign.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: {
          id: true,
          gender: true,
          feesGroup: { select: { name: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
          studentCategory: { select: { name: true } },
        },
      });
      const counts = await studentCounts(assigns.map((assign) => assign.id));
      return assigns.map((assign) => ({
        id: assign.id,
        group: assign.feesGroup.name,
        classSection: classSectionName(assign.class.name, assign.section.name),
        category: assign.studentCategory?.name ?? NOT_SET,
        gender: genderLabel(assign.gender),
        students: counts.get(assign.id) ?? 0,
      }));
    },
  );
}

/**
 * The Students List modal: one line per student per fee, by student name,
 * then by the fee's due date. Null when the assign isn't the session's.
 */
export async function feesAssignView(
  id: number,
  sessionId: number,
): Promise<FeesAssignViewRow[] | null> {
  const assign = await prisma.feesAssign.findFirst({
    where: { id, sessionId },
    select: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      studentFees: {
        select: {
          id: true,
          student: {
            select: {
              id: true,
              admissionNo: true,
              firstName: true,
              lastName: true,
              guardian: { select: { name: true, phone: true } },
            },
          },
          feesMaster: {
            select: { dueDate: true, feesType: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!assign) return null;
  const classSection = classSectionName(assign.class.name, assign.section.name);
  return [...assign.studentFees]
    .sort(
      (a, b) =>
        a.student.firstName.localeCompare(b.student.firstName) ||
        a.student.lastName.localeCompare(b.student.lastName) ||
        a.student.id - b.student.id ||
        a.feesMaster.dueDate.getTime() - b.feesMaster.dueDate.getTime() ||
        a.feesMaster.feesType.name.localeCompare(b.feesMaster.feesType.name) ||
        a.id - b.id,
    )
    .map((fee) => ({
      id: fee.id,
      admissionNo: fee.student.admissionNo,
      studentName: fullName(fee.student),
      classSection,
      feesType: fee.feesMaster.feesType.name,
      guardianName: fee.student.guardian.name,
      mobile: fee.student.guardian.phone,
    }));
}

/** An assign of the working session as the edit form holds it; null if none. */
export async function getFeesAssignForEdit(
  id: number,
  sessionId: number | null,
): Promise<FeesAssignForEdit | null> {
  if (sessionId === null) return null;
  const assign = await prisma.feesAssign.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      feesGroupId: true,
      classId: true,
      sectionId: true,
      gender: true,
      studentCategoryId: true,
    },
  });
  if (!assign) return null;
  const fees = await prisma.studentFee.findMany({
    where: { feesAssignId: assign.id },
    select: { studentId: true, feesMasterId: true },
  });
  return {
    ...assign,
    feesMasterIds: [...new Set(fees.map((fee) => fee.feesMasterId))],
    studentIds: [...new Set(fees.map((fee) => fee.studentId))],
  };
}

/** The form's choices. */
export type FeesAssignFormOptions = {
  sessionName: string;
  groups: AssignChoice[];
  classes: ClassSectionChoice[];
  categories: AssignChoice[];
  /** Each offered group's fees: its fees masters in the session. */
  feesByGroup: Record<number, AssignFee[]>;
  /** The session's assigns (the Add page opens one instead of a duplicate). */
  existing: ExistingAssign[];
};

/**
 * The form's choices: the active groups that aren't for online admission
 * (BR-F6), each with its fees masters of the session (the active ones, and
 * on edit those the assign has, "(Inactive)" if inactive), the class-section
 * pairs, and the active student categories (plus the saved one on edit).
 */
export async function getFeesAssignFormOptions(
  session: { id: number; name: string } | null,
  kept: FeesAssignForEdit | null,
): Promise<FeesAssignFormOptions> {
  // No session yet: no fees to offer, and the save says why.
  const sessionId = session?.id ?? NO_SESSION;
  const [groups, classes, categories, masters, existing] = await Promise.all([
    prisma.feesGroup.findMany({
      where: kept
        ? { id: kept.feesGroupId }
        : { status: "ACTIVE", isOnlineAdmissionFee: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
    classSectionChoices(
      kept ? { classId: kept.classId, sectionId: kept.sectionId } : undefined,
    ),
    prisma.studentCategory.findMany({
      where: {
        OR: [
          { status: "ACTIVE" },
          ...(kept?.studentCategoryId ? [{ id: kept.studentCategoryId }] : []),
        ],
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
    prisma.feesMaster.findMany({
      where: {
        sessionId,
        ...(kept ? { feesGroupId: kept.feesGroupId } : {}),
        OR: [
          { status: "ACTIVE" },
          ...(kept ? [{ id: { in: kept.feesMasterIds } }] : []),
        ],
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        feesGroupId: true,
        amount: true,
        status: true,
        feesType: { select: { name: true } },
      },
    }),
    kept
      ? Promise.resolve([])
      : prisma.feesAssign.findMany({
          where: { sessionId },
          select: {
            id: true,
            feesGroupId: true,
            classId: true,
            sectionId: true,
          },
        }),
  ]);
  const feesByGroup: Record<number, AssignFee[]> = {};
  for (const master of masters) {
    const cents = centsOf(master.amount);
    (feesByGroup[master.feesGroupId] ??= []).push({
      id: master.id,
      name: choiceLabel(master.feesType.name, master.status),
      amount: centsToText(cents),
      amountCents: cents,
    });
  }
  const choice = (row: (typeof groups)[number]) => ({
    id: row.id,
    label: choiceLabel(row.name, row.status),
  });
  return {
    sessionName: session?.name ?? "",
    groups: groups.map(choice),
    classes,
    categories: categories.map(choice),
    feesByGroup,
    existing,
  };
}

const STUDENT_SELECT = {
  id: true,
  admissionNo: true,
  firstName: true,
  lastName: true,
  gender: true,
  studentCategoryId: true,
  guardian: { select: { name: true, phone: true } },
} as const satisfies Prisma.StudentSelect;

type StudentRow = Prisma.StudentGetPayload<{ select: typeof STUDENT_SELECT }>;

function studentOf(
  student: StudentRow,
  classSection: string,
  facts: { inClass: boolean; assigned: boolean },
): AssignStudent {
  return {
    id: student.id,
    admissionNo: student.admissionNo,
    name: fullName(student),
    classSection,
    guardianName: student.guardian.name,
    guardianPhone: student.guardian.phone,
    gender: student.gender,
    categoryId: student.studentCategoryId,
    ...facts,
  };
}

/**
 * The students the form may offer, by name: every ACTIVE student with an
 * ACTIVE enrollment in the class-section this session, and on edit every
 * student with a fee of the assign (wherever they are now). The Gender and
 * Student Category filters are applied by isStudentShown.
 */
export async function assignStudents(
  db: Db,
  where: {
    sessionId: number;
    classId: number;
    sectionId: number;
    assignId: number | null;
  },
): Promise<AssignStudent[]> {
  // One query at a time: inside a transaction they share its connection.
  const enrollments = await db.studentEnrollment.findMany({
    where: {
      sessionId: where.sessionId,
      classId: where.classId,
      sectionId: where.sectionId,
      status: "ACTIVE",
      student: { status: "ACTIVE" },
    },
    select: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      student: { select: STUDENT_SELECT },
    },
  });
  const assignedIds = new Set(
    where.assignId === null
      ? []
      : (
          await db.studentFee.findMany({
            where: { feesAssignId: where.assignId },
            select: { studentId: true },
            distinct: ["studentId"],
          })
        ).map((fee) => fee.studentId),
  );
  const students = enrollments.map((enrollment) =>
    studentOf(
      enrollment.student,
      classSectionName(enrollment.class.name, enrollment.section.name),
      { inClass: true, assigned: assignedIds.has(enrollment.student.id) },
    ),
  );
  const shown = new Set(students.map((student) => student.id));
  const elsewhere = [...assignedIds].filter((id) => !shown.has(id));
  if (elsewhere.length > 0) {
    // Assigned, but no longer active here: shown with their class now.
    const others = await db.student.findMany({
      where: { id: { in: elsewhere } },
      select: {
        ...STUDENT_SELECT,
        enrollments: {
          where: { sessionId: where.sessionId },
          select: {
            class: { select: { name: true } },
            section: { select: { name: true } },
          },
        },
      },
    });
    for (const other of others) {
      const enrollment = other.enrollments[0];
      students.push(
        studentOf(
          other,
          enrollment
            ? classSectionName(enrollment.class.name, enrollment.section.name)
            : NO_VALUE,
          { inClass: false, assigned: true },
        ),
      );
    }
  }
  return students.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}
