// Reads for the Subject Assign pages (A-09, A-10). Session-scoped [S]: every
// read takes the working session (BR-G4). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { choiceLabel } from "../class-setup/rules";
import { ACADEMIC_PATH } from "../entities";
import { offeredTeachers } from "@/features/staff/teachers";
import { subjectLabel } from "./rules";
import type {
  SubjectAssignOptions,
  SubjectAssignRecord,
  SubjectAssignRow,
} from "./schemas";

/**
 * One page of the session's assigns, newest first, each with its subjects
 * and teachers in the order they were added: the popup opens without
 * another request. No session yet: an empty list.
 */
export function listSubjectAssigns(
  searchParams: SearchParams,
  sessionId: number | null,
): Promise<ListPage<SubjectAssignRow>> {
  // -1 matches no row: the list is empty until a session exists.
  const where = { sessionId: sessionId ?? -1 };
  return listPage(
    ACADEMIC_PATH.subjectAssign,
    searchParams,
    () => prisma.subjectAssign.count({ where }),
    async ({ skip, take }) => {
      const assigns = await prisma.subjectAssign.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          status: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
          items: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              subject: {
                select: { name: true, code: true, category: true, type: true },
              },
              teacher: { select: { name: true } },
            },
          },
        },
      });
      return assigns.map((assign) => ({
        id: assign.id,
        className: assign.class.name,
        sectionName: assign.section.name,
        status: assign.status,
        items: assign.items.map((item) => ({
          id: item.id,
          subjectName: item.subject.name,
          subjectCode: item.subject.code,
          category: item.subject.category,
          type: item.subject.type,
          teacherName: item.teacher.name,
        })),
      }));
    },
  );
}

/**
 * The assign an edit page opens, or null when the working session has none
 * with this id (an assign of another session is edited in that session).
 */
export async function getSubjectAssign(
  id: number,
  sessionId: number,
): Promise<SubjectAssignRecord | null> {
  const assign = await prisma.subjectAssign.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      classId: true,
      sectionId: true,
      status: true,
      items: {
        orderBy: { id: "asc" },
        select: { subjectId: true, teacherId: true },
      },
    },
  });
  if (!assign) return null;
  return {
    id: assign.id,
    classId: assign.classId,
    sectionId: assign.sectionId,
    status: assign.status,
    rows: assign.items,
  };
}

/**
 * The Subject and Teacher choices. Subjects: the active ones by name,
 * "Name (Code)", plus any inactive one the edited assign still has (BR-G2).
 * Teachers: users with the Teacher role, by name, but inactive staff
 * (BR-P6), unless the edited assign has them: "Name (Inactive)".
 */
export async function subjectAssignOptions(
  editing: SubjectAssignRecord | null,
): Promise<SubjectAssignOptions> {
  const keptSubjects = editing?.rows.map((row) => row.subjectId) ?? [];
  const keptTeachers = editing?.rows.map((row) => row.teacherId) ?? [];
  const [subjects, teachers] = await Promise.all([
    prisma.subject.findMany({
      where:
        keptSubjects.length > 0
          ? { OR: [{ status: "ACTIVE" }, { id: { in: keptSubjects } }] }
          : { status: "ACTIVE" },
      orderBy: [{ name: "asc" }, { code: "asc" }],
      select: { id: true, name: true, code: true, status: true },
    }),
    prisma.user.findMany({
      where: offeredTeachers(keptTeachers),
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, staff: { select: { status: true } } },
    }),
  ]);
  return {
    subjects: subjects.map((subject) => ({
      id: subject.id,
      label: choiceLabel(
        subjectLabel(subject.name, subject.code),
        subject.status,
      ),
    })),
    teachers: teachers.map((teacher) => ({
      id: teacher.id,
      label: choiceLabel(teacher.name, teacher.staff?.status ?? "ACTIVE"),
    })),
  };
}
