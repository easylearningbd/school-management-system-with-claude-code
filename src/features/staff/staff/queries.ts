// Reads for the Staff pages (A-47, A-48): the form's choices, the edit
// page's record and the list. Callers check the role first.
import "server-only";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import { activeOrKept } from "@/features/students/students/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/format";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { STAFF_PATH } from "../entities";
import {
  fullName,
  parseStaffFilter,
  phoneWordDigits,
  splitName,
  STAFF_ROLE,
  type StaffListFilter,
} from "./rules";
import type {
  StaffChoice,
  StaffFormOptions,
  StaffRecord,
  StaffRow,
} from "./schemas";

type Choosable = { id: number; name: string; status: "ACTIVE" | "INACTIVE" };

function choice(row: Choosable): StaffChoice {
  return { id: row.id, label: choiceLabel(row.name, row.status) };
}

/** The staff member's own choices, kept offered on edit even if inactive. */
export type KeptChoices = {
  designationId: number | null;
  departmentId: number | null;
};

/**
 * What Create / Edit Staff offer: the active designations and departments
 * by name (BR-G2); on edit, the saved ones too, labelled "(Inactive)".
 */
export async function staffFormOptions(
  keep?: Partial<KeptChoices>,
): Promise<StaffFormOptions> {
  const select = { id: true, name: true, status: true } as const;
  const orderBy = [{ name: "asc" as const }, { id: "asc" as const }];
  const [designations, departments] = await Promise.all([
    prisma.designation.findMany({
      where: activeOrKept(keep?.designationId),
      orderBy,
      select,
    }),
    prisma.department.findMany({
      where: activeOrKept(keep?.departmentId),
      orderBy,
      select,
    }),
  ]);
  return {
    designations: designations.map(choice),
    departments: departments.map(choice),
  };
}

/**
 * The list's Select Department and Select Designation choices: all of
 * them, so old records can still be found; inactive ones say so.
 */
export async function staffFilterOptions(): Promise<StaffFormOptions> {
  const select = { id: true, name: true, status: true } as const;
  const orderBy = [{ name: "asc" as const }, { id: "asc" as const }];
  const [designations, departments] = await Promise.all([
    prisma.designation.findMany({ orderBy, select }),
    prisma.department.findMany({ orderBy, select }),
  ]);
  return {
    designations: designations.map(choice),
    departments: departments.map(choice),
  };
}

const FILE = { select: { id: true, originalName: true } } as const;

/**
 * A teacher for the edit page, by user id, or null when the id is not a
 * teacher's (unknown, an admin, a student). A teacher without a staff row
 * gets the user's name (split in two), email, phone and date of birth.
 */
export async function getStaffForEdit(
  userId: string,
): Promise<StaffRecord | null> {
  const user = await prisma.user.findFirst({
    where: { id: userId, role: STAFF_ROLE },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      dateOfBirth: true,
      staff: {
        include: {
          imageFile: FILE,
          documents: {
            orderBy: { id: "asc" },
            select: { id: true, name: true, file: FILE },
          },
        },
      },
    },
  });
  if (!user) return null;
  const { staff } = user;
  if (!staff) {
    const name = splitName(user.name);
    return {
      userId: user.id,
      hasStaffRow: false,
      staffCode: "",
      designationId: null,
      departmentId: null,
      firstName: name.firstName,
      lastName: name.lastName || null,
      fatherName: null,
      motherName: null,
      gender: null,
      dateOfBirth: user.dateOfBirth ? toIsoDate(user.dateOfBirth) : "",
      joiningDate: null,
      maritalStatus: null,
      status: "ACTIVE",
      image: null,
      email: user.email,
      phone: user.phone,
      emergencyContact: null,
      basicSalary: "",
      currentAddress: null,
      permanentAddress: null,
      documents: [],
    };
  }
  return {
    userId: user.id,
    hasStaffRow: true,
    staffCode: staff.staffCode,
    designationId: staff.designationId,
    departmentId: staff.departmentId,
    firstName: staff.firstName,
    lastName: staff.lastName,
    fatherName: staff.fatherName,
    motherName: staff.motherName,
    gender: staff.gender,
    dateOfBirth: toIsoDate(staff.dateOfBirth),
    joiningDate: staff.joiningDate ? toIsoDate(staff.joiningDate) : null,
    maritalStatus: staff.maritalStatus,
    status: staff.status,
    image: staff.imageFile
      ? { id: staff.imageFile.id, name: staff.imageFile.originalName }
      : null,
    email: user.email,
    phone: staff.phone,
    emergencyContact: staff.emergencyContact,
    basicSalary: staff.basicSalary.toFixed(2),
    currentAddress: staff.currentAddress,
    permanentAddress: staff.permanentAddress,
    documents: staff.documents.map((document) => ({
      id: document.id,
      name: document.name,
      file: { id: document.file.id, name: document.file.originalName },
    })),
  };
}

/**
 * The teachers a list shows: every teacher user, with or without a staff
 * row; in the chosen department and designation (only staff rows have
 * them); matching every word of the search in a name, the email or a phone.
 */
function listWhere({
  departmentId,
  designationId,
  words,
}: StaffListFilter): Prisma.UserWhereInput {
  const staff: Prisma.StaffWhereInput = {
    ...(departmentId === null ? {} : { departmentId }),
    ...(designationId === null ? {} : { designationId }),
  };
  return {
    role: STAFF_ROLE,
    ...(Object.keys(staff).length > 0 ? { staff: { is: staff } } : {}),
    // The columns' collation (utf8mb4_unicode_ci) ignores case.
    AND: words.map((word) => {
      const digits = phoneWordDigits(word);
      return {
        OR: [
          { name: { contains: word } },
          { email: { contains: word } },
          { phone: { contains: word } },
          { staff: { is: { firstName: { contains: word } } } },
          { staff: { is: { lastName: { contains: word } } } },
          { staff: { is: { phone: { contains: word } } } },
          ...(digits === null
            ? []
            : [{ staff: { is: { phoneDigits: { contains: digits } } } }]),
        ],
      };
    }),
  };
}

/**
 * One page of the Staff list, newest first, with ?role=, ?department=,
 * ?designation= and ?q= applied. Every row is a teacher, so ?role=teacher
 * changes nothing.
 */
export async function listStaff(
  searchParams: SearchParams,
): Promise<ListPage<StaffRow>> {
  const where = listWhere(
    await withKnownChoices(parseStaffFilter(searchParams)),
  );
  return listPage(
    STAFF_PATH.staff,
    searchParams,
    () => prisma.user.count({ where }),
    async ({ skip, take }) => {
      const users = await prisma.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          staff: {
            select: {
              staffCode: true,
              firstName: true,
              lastName: true,
              imageFileId: true,
              phone: true,
              status: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
            },
          },
        },
      });
      return users.map((user): StaffRow => {
        const { staff } = user;
        return {
          id: user.id,
          name: staff ? fullName(staff) : user.name,
          staffCode: staff?.staffCode ?? null,
          imageFileId: staff?.imageFileId ?? null,
          departmentName: staff?.department.name ?? null,
          designationName: staff?.designation.name ?? null,
          email: user.email,
          phone: staff?.phone ?? user.phone,
          // A teacher without a staff row can sign in: Active.
          status: staff?.status ?? "ACTIVE",
        };
      });
    },
  );
}

/**
 * The filter without a department or designation that isn't there
 * (deleted, or a made-up id): it is ignored, as an id that isn't a number
 * is.
 */
async function withKnownChoices(
  filter: StaffListFilter,
): Promise<StaffListFilter> {
  const [department, designation] = await Promise.all([
    filter.departmentId === null
      ? 0
      : prisma.department.count({ where: { id: filter.departmentId } }),
    filter.designationId === null
      ? 0
      : prisma.designation.count({ where: { id: filter.designationId } }),
  ]);
  return {
    ...filter,
    departmentId: department > 0 ? filter.departmentId : null,
    designationId: designation > 0 ? filter.designationId : null,
  };
}
