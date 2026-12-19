// Reads for A-35 Online Admission (admin). Callers check the role first.
// The list shows every session's applications (they are usually for next
// year), not only the top bar's session.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { GENDER_LABEL } from "@/features/students/students/rules";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import {
  formatCalendarDate,
  formatDate,
  formatListDateTime,
} from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { ADMISSION_PATH } from "../entities";
import {
  type AdmissionFileKind,
  type AdmissionListFilter,
  fullName,
  parseAdmissionFilter,
} from "../rules";
import type {
  ApplicationClassChoice,
  ApplicationRecord,
  ApplicationRow,
} from "./schemas";

function listWhere({
  classId,
  status,
  words,
}: AdmissionListFilter): Prisma.OnlineAdmissionWhereInput {
  return {
    ...(classId === null ? {} : { classId }),
    ...(status === null ? {} : { status }),
    // Each word must match somewhere. The columns' collation
    // (utf8mb4_unicode_ci) ignores case.
    AND: words.map((word) => ({
      OR: [
        { firstName: { contains: word } },
        { lastName: { contains: word } },
        { applicationNo: { contains: word } },
        { guardianName: { contains: word } },
        { guardianPhone: { contains: word } },
        { email: { contains: word } },
      ],
    })),
  };
}

/** One page of applications, newest first, with ?class=, ?status= and ?q=. */
export function listApplications(
  searchParams: SearchParams,
): Promise<ListPage<ApplicationRow>> {
  const where = listWhere(parseAdmissionFilter(searchParams));
  return listPage(
    ADMISSION_PATH.list,
    searchParams,
    () => prisma.onlineAdmission.count({ where }),
    async ({ skip, take }) => {
      const rows = await prisma.onlineAdmission.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: {
          id: true,
          applicationNo: true,
          firstName: true,
          lastName: true,
          guardianName: true,
          guardianPhone: true,
          status: true,
          createdAt: true,
          session: { select: { name: true } },
          schoolClass: { select: { name: true } },
          section: { select: { name: true } },
          files: {
            where: { kind: "STUDENT_IMAGE" },
            select: { id: true },
          },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        applicationNo: row.applicationNo,
        studentName: fullName(row),
        photoFileId: row.files[0]?.id ?? null,
        className: row.schoolClass.name,
        sectionName: row.section.name,
        sessionName: row.session.name,
        guardianName: row.guardianName,
        guardianPhone: row.guardianPhone,
        submittedOn: formatDate(row.createdAt),
        status: row.status,
      }));
    },
  );
}

/** The Class filter: every class with a Class Setup. */
export async function applicationClassChoices(): Promise<
  ApplicationClassChoice[]
> {
  const classes = await prisma.schoolClass.findMany({
    where: { classSetup: { isNot: null } },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  return classes.map((schoolClass) => ({
    id: schoolClass.id,
    label: schoolClass.name,
  }));
}

/** An application as its View page shows it, or null for an unknown id. */
export async function getApplication(
  id: number,
): Promise<ApplicationRecord | null> {
  const row = await prisma.onlineAdmission.findUnique({
    where: { id },
    include: {
      session: { select: { name: true } },
      schoolClass: { select: { name: true } },
      section: { select: { name: true } },
      shift: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      files: { select: { id: true, kind: true } },
    },
  });
  if (!row) return null;
  const fileOf = (kind: AdmissionFileKind) =>
    row.files.find((file) => file.kind === kind)?.id ?? null;
  return {
    id: row.id,
    applicationNo: row.applicationNo,
    studentName: fullName(row),
    status: row.status,
    submittedAt: formatListDateTime(row.createdAt),
    reviewedBy: row.reviewedBy?.name ?? null,
    reviewedAt: row.reviewedAt ? formatListDateTime(row.reviewedAt) : null,
    student: {
      photoFileId: fileOf("STUDENT_IMAGE"),
      items: [
        { label: "First Name", value: row.firstName },
        { label: "Last Name", value: row.lastName },
        { label: "Email Address", value: row.email },
        { label: "Date Of Birth", value: formatCalendarDate(row.dateOfBirth) },
        { label: "Gender", value: GENDER_LABEL[row.gender] },
        { label: "Religion", value: row.religion },
        { label: "Place Of Birth", value: row.placeOfBirth },
        { label: "Student Nationality", value: row.nationality },
        {
          label: "Student Spoken Language At Home",
          value: row.spokenLanguage,
        },
        { label: "Residence Address", value: row.residenceAddress },
      ],
    },
    academic: [
      { label: "Academic Year Session", value: row.session.name },
      { label: "Class", value: row.schoolClass.name },
      { label: "Section", value: row.section.name },
      { label: "Shift", value: row.shift?.name ?? null },
    ],
    previousSchool: {
      attended: row.attendedPreviously,
      name: row.previousSchoolName,
    },
    document: { name: row.documentName, fileId: fileOf("DOCUMENT") },
    guardian: {
      photoFileId: fileOf("GUARDIAN_IMAGE"),
      items: [
        { label: "Guardian Name", value: row.guardianName },
        { label: "Guardian Phone", value: row.guardianPhone },
        { label: "Guardian Profession", value: row.guardianProfession },
      ],
    },
    father: {
      photoFileId: fileOf("FATHER_IMAGE"),
      items: [
        { label: "Father Name", value: row.fatherName },
        { label: "Father Phone", value: row.fatherPhone },
        { label: "Father Nationality", value: row.fatherNationality },
        { label: "Father Profession", value: row.fatherProfession },
      ],
    },
    mother: {
      photoFileId: fileOf("MOTHER_IMAGE"),
      items: [
        { label: "Mother Name", value: row.motherName },
        { label: "Mother Phone", value: row.motherPhone },
        { label: "Mother Profession", value: row.motherProfession },
      ],
    },
  };
}

/** An application's file as /api/admission-files/[id] serves it. */
export function findAdmissionFile(id: number) {
  return prisma.onlineAdmissionFile.findUnique({
    where: { id },
    select: {
      id: true,
      kind: true,
      storageKey: true,
      mimeType: true,
      originalName: true,
    },
  });
}
