// Reads for the student pages: the form's choices, the edit page's record,
// a guardian's other students, the list and the details page. Callers check
// the role first.
import "server-only";
import type { ClassSectionChoice } from "@/components/shared/class-section-select";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { classSectionChoices } from "@/features/academic/class-setup/queries";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { formatDate, toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import {
  activeOrKept,
  fullName,
  parseStudentFilter,
  rollNoOf,
  type StudentListFilter,
} from "./rules";
import type {
  Sibling,
  StudentChoice,
  StudentDetails,
  StudentFormOptions,
  StudentGuardianDetails,
  StudentProfile,
  StudentRecord,
  StudentRow,
} from "./schemas";

/** The student's own choices, kept offered on edit even if now inactive. */
export type KeptChoices = {
  departmentId: number | null;
  classId: number;
  sectionId: number;
  shiftId: number | null;
  studentCategoryId: number | null;
  guardianId: number;
};

/**
 * What Student Create / Edit offer: the active departments by name, classes
 * with their Class Setup sections (ClassSectionSelect), and the active
 * shifts, categories and guardians (BR-G2). On edit, `keep` holds the
 * student's own, offered even when they have become inactive.
 */
export async function studentFormOptions(
  keep?: Partial<KeptChoices>,
): Promise<StudentFormOptions> {
  const pair =
    keep?.classId != null && keep.sectionId != null
      ? { classId: keep.classId, sectionId: keep.sectionId }
      : undefined;
  const [departments, classes, shifts, categories, guardians] =
    await Promise.all([
      prisma.department.findMany({
        where: activeOrKept(keep?.departmentId),
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true, status: true },
      }),
      classSectionChoices(pair),
      prisma.shift.findMany({
        where: activeOrKept(keep?.shiftId),
        orderBy: { id: "asc" },
        select: { id: true, name: true, status: true },
      }),
      prisma.studentCategory.findMany({
        where: activeOrKept(keep?.studentCategoryId),
        orderBy: { id: "asc" },
        select: { id: true, name: true, status: true },
      }),
      prisma.guardian.findMany({
        where: activeOrKept(keep?.guardianId),
        orderBy: { name: "asc" },
        select: { id: true, name: true, phone: true, status: true },
      }),
    ]);
  const choice = (row: {
    id: number;
    name: string;
    status: "ACTIVE" | "INACTIVE";
  }): StudentChoice => ({
    id: row.id,
    label: choiceLabel(row.name, row.status),
  });
  return {
    departments: departments.map(choice),
    classes,
    shifts: shifts.map(choice),
    categories: categories.map(choice),
    guardians: guardians.map((guardian) =>
      choice({ ...guardian, name: `${guardian.name} (${guardian.phone})` }),
    ),
  };
}

const FILE = { select: { id: true, originalName: true } } as const;

/** A student for the edit page, with the working session's enrollment. */
export async function getStudentForEdit(
  id: number,
  sessionId: number | null,
): Promise<StudentRecord | null> {
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: { select: { displayUsername: true, username: true } },
      imageFile: FILE,
      previousSchoolFile: FILE,
      documents: {
        orderBy: { id: "asc" },
        select: { id: true, name: true, file: FILE },
      },
      enrollments: {
        where: { sessionId: sessionId ?? -1 },
        select: { classId: true, sectionId: true, shiftId: true, rollNo: true },
      },
    },
  });
  if (!student) return null;
  const savedFile = (file: { id: number; originalName: string } | null) =>
    file ? { id: file.id, name: file.originalName } : null;
  return {
    id: student.id,
    admissionNo: student.admissionNo,
    firstName: student.firstName,
    lastName: student.lastName,
    arabicName: student.arabicName,
    dateOfBirth: toIsoDate(student.dateOfBirth),
    gender: student.gender,
    religion: student.religion,
    bloodGroup: student.bloodGroup,
    studentCategoryId: student.studentCategoryId,
    status: student.status,
    image: savedFile(student.imageFile),
    departmentId: student.departmentId,
    enrollment: student.enrollments[0] ?? null,
    admissionDate: toIsoDate(student.admissionDate),
    attendedPreviously: student.attendedPreviously,
    previousSchoolInfo: student.previousSchoolInfo,
    previousSchoolFile: savedFile(student.previousSchoolFile),
    guardianId: student.guardianId,
    mobile: student.mobile,
    email: student.email,
    residenceAddress: student.residenceAddress,
    emergencyContact: student.emergencyContact,
    placeOfBirth: student.placeOfBirth,
    nationality: student.nationality,
    cprNumber: student.cprNumber,
    spokenLanguage: student.spokenLanguage,
    idCertificate: student.idCertificate,
    healthStatus: student.healthStatus,
    rankInFamily: student.rankInFamily,
    siblingsCount: student.siblingsCount,
    username: student.user.displayUsername ?? student.user.username,
    documents: student.documents.map((document) => ({
      id: document.id,
      name: document.name,
      file: { id: document.file.id, name: document.file.originalName },
    })),
  };
}

/** The most siblings the form lists; a guardian has a handful at most. */
const SIBLINGS_SHOWN = 50;

/**
 * The guardian's students, but the one being edited, oldest admission first,
 * with their class and roll in the working session (Student Edit.png).
 */
export async function listSiblings(
  guardianId: number,
  exceptStudentId: number | null,
  sessionId: number | null,
): Promise<Sibling[]> {
  const students = await prisma.student.findMany({
    where: {
      guardianId,
      ...(exceptStudentId === null ? {} : { id: { not: exceptStudentId } }),
    },
    orderBy: [{ admissionDate: "asc" }, { id: "asc" }],
    take: SIBLINGS_SHOWN,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNo: true,
      dateOfBirth: true,
      admissionDate: true,
      email: true,
      mobile: true,
      enrollments: {
        where: { sessionId: sessionId ?? -1 },
        select: { rollNo: true, class: { select: { name: true } } },
      },
    },
  });
  return students.map((student) => {
    const enrollment = student.enrollments[0];
    return {
      id: student.id,
      name: fullName(student),
      admissionNo: student.admissionNo,
      rollNo: enrollment?.rollNo ?? null,
      className: enrollment?.class.name ?? null,
      dateOfBirth: formatDate(student.dateOfBirth),
      admissionDate: formatDate(student.admissionDate),
      email: student.email,
      mobile: student.mobile,
    };
  });
}

/**
 * The students a list shows: enrolled in the working session, in the chosen
 * class and section and department, matching every word of the keyword in
 * a name, the Admission No, the mobile or (a number) the roll number.
 */
function listWhere(
  sessionId: number,
  { classId, sectionId, departmentId, words }: StudentListFilter,
): Prisma.StudentWhereInput {
  return {
    ...(departmentId === null ? {} : { departmentId }),
    enrollments: {
      some: {
        sessionId,
        ...(classId === null ? {} : { classId }),
        ...(sectionId === null ? {} : { sectionId }),
      },
    },
    // The columns' collation (utf8mb4_unicode_ci) ignores case.
    AND: words.map((word) => {
      const rollNo = rollNoOf(word);
      return {
        OR: [
          { firstName: { contains: word } },
          { lastName: { contains: word } },
          { admissionNo: { contains: word } },
          { mobile: { contains: word } },
          ...(rollNo === null
            ? []
            : [{ enrollments: { some: { sessionId, rollNo } } }]),
        ],
      };
    }),
  };
}

/**
 * One page of the Student List, newest first, with ?class=, ?section=,
 * ?department= and ?q= applied. `path` is the list asking (admin or
 * teacher), for the past-the-end redirect; `scope` the students the user
 * may see (teacherStudentScope), all if left out. No working session: no
 * rows.
 */
export async function listStudents(
  path: string,
  searchParams: SearchParams,
  sessionId: number | null,
  scope: Prisma.StudentWhereInput = {},
): Promise<ListPage<StudentRow>> {
  const filter = await withKnownDepartment(parseStudentFilter(searchParams));
  const where: Prisma.StudentWhereInput =
    sessionId === null
      ? { id: -1 }
      : { AND: [scope, listWhere(sessionId, filter)] };
  return listPage(
    path,
    searchParams,
    () => prisma.student.count({ where }),
    async ({ skip, take }) => {
      const students = await prisma.student.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          imageFileId: true,
          gender: true,
          mobile: true,
          status: true,
          department: { select: { name: true } },
          guardian: { select: { name: true } },
          enrollments: {
            where: { sessionId: sessionId ?? -1 },
            select: {
              rollNo: true,
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
      });
      return students.map((student) => {
        const enrollment = student.enrollments[0];
        return {
          id: student.id,
          name: fullName(student),
          admissionNo: student.admissionNo,
          imageFileId: student.imageFileId,
          rollNo: enrollment?.rollNo ?? null,
          departmentName: student.department?.name ?? null,
          className: enrollment?.class.name ?? null,
          sectionName: enrollment?.section.name ?? null,
          guardianName: student.guardian.name,
          gender: student.gender,
          mobile: student.mobile,
          status: student.status,
        };
      });
    },
  );
}

/**
 * The filter without a department that isn't there (deleted, or a made-up
 * id): it is ignored, as an id that isn't a number is.
 */
async function withKnownDepartment(
  filter: StudentListFilter,
): Promise<StudentListFilter> {
  if (filter.departmentId === null) return filter;
  const known = await prisma.department.count({
    where: { id: filter.departmentId },
  });
  return known > 0 ? filter : { ...filter, departmentId: null };
}

/**
 * The list's Select Department filter: every department by name, inactive
 * ones too (students may still have them), marked "(Inactive)".
 */
export async function studentListDepartments(): Promise<StudentChoice[]> {
  const departments = await prisma.department.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, status: true },
  });
  return departments.map((department) => ({
    id: department.id,
    label: choiceLabel(department.name, department.status),
  }));
}

/**
 * The list's Select Class / Select Section filters: every class with a
 * Class Setup and its linked sections, inactive ones too (students may
 * still be enrolled in them), marked "(Inactive)".
 */
export async function studentListClasses(): Promise<ClassSectionChoice[]> {
  const classes = await prisma.schoolClass.findMany({
    where: { classSetup: { isNot: null } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      status: true,
      classSetup: {
        select: {
          sections: {
            orderBy: { section: { name: "asc" } },
            select: {
              section: { select: { id: true, name: true, status: true } },
            },
          },
        },
      },
    },
  });
  return classes.map((schoolClass) => ({
    id: schoolClass.id,
    label: choiceLabel(schoolClass.name, schoolClass.status),
    sections: (schoolClass.classSetup?.sections ?? []).map(({ section }) => ({
      id: section.id,
      label: choiceLabel(section.name, section.status),
    })),
  }));
}

/**
 * A student's details page header and cards (A-55, T-18), with the class,
 * section and roll of the working session. Null when there is no such
 * student or the student is outside `scope` (teacherStudentScope).
 */
export async function getStudentDetails(
  id: number,
  sessionId: number | null,
  scope: Prisma.StudentWhereInput = {},
): Promise<StudentDetails | null> {
  const student = await prisma.student.findFirst({
    where: { AND: [{ id }, scope] },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNo: true,
      imageFileId: true,
      admissionDate: true,
      enrollments: {
        where: { sessionId: sessionId ?? -1 },
        select: {
          rollNo: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
  });
  if (!student) return null;
  const enrollment = student.enrollments[0];
  return {
    id: student.id,
    name: fullName(student),
    admissionNo: student.admissionNo,
    imageFileId: student.imageFileId,
    enrollment: enrollment
      ? {
          className: enrollment.class.name,
          sectionName: enrollment.section.name,
          rollNo: enrollment.rollNo,
        }
      : null,
    admissionDate: formatDate(student.admissionDate),
  };
}

/** The Profile tab. The page has already checked the student and scope. */
export async function getStudentProfile(
  id: number,
): Promise<StudentProfile | null> {
  const student = await prisma.student.findUnique({
    where: { id },
    select: {
      firstName: true,
      lastName: true,
      admissionNo: true,
      dateOfBirth: true,
      gender: true,
      department: { select: { name: true } },
      mobile: true,
      email: true,
      nationality: true,
      placeOfBirth: true,
      residenceAddress: true,
    },
  });
  if (!student) return null;
  return {
    name: fullName(student),
    admissionNo: student.admissionNo,
    dateOfBirth: formatDate(student.dateOfBirth),
    gender: student.gender,
    department: student.department?.name ?? null,
    mobile: student.mobile,
    email: student.email,
    nationality: student.nationality,
    placeOfBirth: student.placeOfBirth,
    address: student.residenceAddress,
  };
}

/** The Guardian tab: the student's guardian, father and mother. */
export async function getStudentGuardian(
  id: number,
): Promise<StudentGuardianDetails | null> {
  const student = await prisma.student.findUnique({
    where: { id },
    select: {
      guardian: {
        select: {
          name: true,
          phone: true,
          email: true,
          relation: true,
          profession: true,
          fatherName: true,
          fatherPhone: true,
          fatherProfession: true,
          fatherNationality: true,
          motherName: true,
          motherPhone: true,
          motherProfession: true,
        },
      },
    },
  });
  if (!student) return null;
  const g = student.guardian;
  return {
    father: {
      name: g.fatherName,
      phone: g.fatherPhone,
      profession: g.fatherProfession,
      nationality: g.fatherNationality,
    },
    mother: {
      name: g.motherName,
      phone: g.motherPhone,
      profession: g.motherProfession,
    },
    guardian: {
      name: g.name,
      phone: g.phone,
      email: g.email,
      relation: g.relation,
      profession: g.profession,
    },
  };
}
