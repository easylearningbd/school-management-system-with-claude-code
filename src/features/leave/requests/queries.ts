// Reads for the Request Log (A-41) and its Add / Edit pages (A-42).
// Callers check the role first. Session-scoped: the working session's
// requests only.
import "server-only";
import type { SearchableOption } from "@/components/shared/searchable-select";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { LEAVE_PATH } from "../entities";
import { LEAVE_ROW_SELECT, toLeaveRow } from "../rows";
import type { LeaveRequestRow } from "../schemas";
import type { LeaveRequestForEdit, LeaveRequestFormOptions } from "./schemas";

/** One page of the session's requests, newest first. */
export function listLeaveRequests(
  sessionId: number | null,
  searchParams: SearchParams,
): Promise<ListPage<LeaveRequestRow>> {
  const where = { sessionId: sessionId ?? -1 };
  return listPage(
    LEAVE_PATH.admin.requests,
    searchParams,
    () => prisma.leaveRequest.count({ where }),
    async ({ skip, take }) => {
      const rows = await prisma.leaveRequest.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: LEAVE_ROW_SELECT,
      });
      return rows.map(toLeaveRow);
    },
  );
}

/** "Emily Parker (2023316)": the admission number tells equal names apart. */
function studentLabel(student: {
  firstName: string;
  lastName: string;
  admissionNo: string;
}): string {
  return `${student.firstName} ${student.lastName} (${student.admissionNo})`;
}

const pairKey = (classId: number, sectionId: number) =>
  `${classId}-${sectionId}`;

/**
 * The form's choices: the Class → Section pairs, the actively enrolled
 * students of each pair in the session (enrollment and student Active),
 * and the Active student leave types. What an edited request already has
 * stays offered: its class-section, its student (under that pair, even if
 * no longer enrolled) and its leave type, marked "(Inactive)".
 */
export async function leaveRequestFormOptions(
  sessionId: number | null,
  kept: LeaveRequestForEdit | null = null,
): Promise<LeaveRequestFormOptions> {
  const keptPair =
    kept && kept.classId !== null && kept.sectionId !== null
      ? { classId: kept.classId, sectionId: kept.sectionId }
      : undefined;
  const [classes, enrollments, keptStudent, types] = await Promise.all([
    classSectionChoices(keptPair),
    sessionId === null
      ? []
      : prisma.studentEnrollment.findMany({
          where: { sessionId, status: "ACTIVE", student: { status: "ACTIVE" } },
          orderBy: [
            { student: { firstName: "asc" } },
            { student: { lastName: "asc" } },
            { id: "asc" },
          ],
          select: {
            classId: true,
            sectionId: true,
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                admissionNo: true,
              },
            },
          },
        }),
    kept
      ? prisma.student.findUnique({
          where: { id: kept.studentId },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNo: true,
            status: true,
          },
        })
      : null,
    prisma.leaveType.findMany({
      where: {
        role: "STUDENT",
        OR: [{ status: "ACTIVE" }, ...(kept ? [{ id: kept.leaveTypeId }] : [])],
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
  ]);

  const students: Record<string, SearchableOption[]> = {};
  for (const { classId, sectionId, student } of enrollments) {
    (students[pairKey(classId, sectionId)] ??= []).push({
      id: student.id,
      label: studentLabel(student),
    });
  }
  if (keptStudent && keptPair) {
    const list = (students[pairKey(keptPair.classId, keptPair.sectionId)] ??=
      []);
    if (!list.some((option) => option.id === keptStudent.id)) {
      list.unshift({
        id: keptStudent.id,
        label: choiceLabel(studentLabel(keptStudent), keptStudent.status),
      });
    }
  }
  return {
    classes,
    students,
    leaveTypes: types.map((type) => ({
      id: type.id,
      label: choiceLabel(type.name, type.status),
    })),
  };
}

/**
 * A request of the session as its edit page opens it, with the student's
 * class-section in that session; null when there is no such request.
 */
export async function getLeaveRequestForEdit(
  id: number,
  sessionId: number | null,
): Promise<LeaveRequestForEdit | null> {
  if (sessionId === null) return null;
  const request = await prisma.leaveRequest.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      sessionId: true,
      studentId: true,
      leaveTypeId: true,
      startDate: true,
      endDate: true,
      status: true,
      description: true,
      attachmentFile: { select: { id: true, originalName: true } },
    },
  });
  if (!request) return null;
  const enrollment = await prisma.studentEnrollment.findUnique({
    where: {
      studentId_sessionId: {
        studentId: request.studentId,
        sessionId: request.sessionId,
      },
    },
    select: { classId: true, sectionId: true },
  });
  return {
    id: request.id,
    classId: enrollment?.classId ?? null,
    sectionId: enrollment?.sectionId ?? null,
    studentId: request.studentId,
    leaveTypeId: request.leaveTypeId,
    startDate: toIsoDate(request.startDate),
    endDate: toIsoDate(request.endDate),
    status: request.status,
    description: request.description ?? "",
    attachment: request.attachmentFile && {
      id: request.attachmentFile.id,
      name: request.attachmentFile.originalName,
    },
  };
}
