// Reads for Fees Collect (admin; PRD §4.3 Finance ▸ Fees). Callers check
// the role first. Fees are session-scoped through their fees assign: every
// read takes the working session's id, and with no session there is
// nothing to show. The fees details reuse the student's fee lines (BR-F2:
// an unpaid fee's fine today, a paid fee's saved figures), so Fees Collect,
// Student Details ▸ Fees and S-04 always show the same numbers.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { classSectionText } from "@/features/attendance/rules";
import { fullName } from "@/features/students/students/rules";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { formatCalendarDate, todayAtSchool } from "@/lib/format";
import {
  pageCount,
  PER_PAGE_OPTIONS,
  type ListPage,
  type PageRequest,
  type PerPage,
  type SearchParams,
} from "@/lib/pagination";
import { FEES_PATH } from "../entities";
import { feesMasterSearchText } from "../masters/rules";
import {
  feeRecords,
  studentFeeRow,
  type StudentFeeRow,
} from "../student-fees/queries";
import { studentFeeLines } from "../student-fees/rules";
import {
  DETAILS_PER_PAGE,
  parseCollectSearch,
  type CollectSearch,
} from "./rules";

/** Empty cells of the student card and the search list. */
const NOT_SET = "N/A";

/** "Fees Collect" (Fees Collect 2.png): one student who has fees. */
export type CollectStudentRow = {
  id: number;
  name: string;
  admissionNo: string;
  /** "One (A)", or "N/A" without an enrollment in the session. */
  classSection: string;
  guardianName: string;
  /** The guardian's phone, as the design's Mobile Number. */
  mobile: string;
};

/** Students with at least one fee in the session. */
function hasFeesIn(sessionId: number): Prisma.StudentWhereInput {
  return { fees: { some: { feesAssign: { sessionId } } } };
}

function searchWhere(
  search: CollectSearch,
  sessionId: number,
): Prisma.StudentWhereInput {
  const and: Prisma.StudentWhereInput[] = [hasFeesIn(sessionId)];
  if (search.classId !== null) {
    and.push({
      enrollments: {
        some: {
          sessionId,
          classId: search.classId,
          ...(search.sectionId === null ? {} : { sectionId: search.sectionId }),
        },
      },
    });
  }
  if (search.studentId !== null) and.push({ id: search.studentId });
  // Each word in the first or last name or the admission no (any case).
  for (const word of search.words) {
    and.push({
      OR: [
        { firstName: { contains: word } },
        { lastName: { contains: word } },
        { admissionNo: { contains: word } },
      ],
    });
  }
  return { AND: and };
}

/**
 * The search list: the working session's students with fees who match the
 * filters, by name; null before Search is pressed.
 */
export async function listCollectStudents(
  searchParams: SearchParams,
  sessionId: number | null,
): Promise<ListPage<CollectStudentRow> | null> {
  const search = parseCollectSearch(searchParams);
  if (search === null) return null;
  // No session yet: an id no row has, so the list is simply empty.
  const session = sessionId ?? 0;
  const where = searchWhere(search, session);
  return listPage(
    FEES_PATH.collect,
    searchParams,
    () => prisma.student.count({ where }),
    async ({ skip, take }) => {
      const students = await prisma.student.findMany({
        where,
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
        skip,
        take,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          guardian: { select: { name: true, phone: true } },
          enrollments: {
            where: { sessionId: session },
            select: {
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
          classSection: enrollment
            ? classSectionText(enrollment.class.name, enrollment.section.name)
            : NOT_SET,
          guardianName: student.guardian.name,
          mobile: student.guardian.phone,
        };
      });
    },
  );
}

/** Select Student: a class-section's students who have fees, by name. */
export async function collectStudentChoices(
  sessionId: number,
  classId: number,
  sectionId: number,
): Promise<{ id: number; label: string }[]> {
  const students = await prisma.student.findMany({
    where: {
      AND: [
        hasFeesIn(sessionId),
        { enrollments: { some: { sessionId, classId, sectionId } } },
      ],
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
    select: { id: true, firstName: true, lastName: true, admissionNo: true },
  });
  return students.map((student) => ({
    id: student.id,
    label: `${fullName(student)} (${student.admissionNo})`,
  }));
}

/** The "Fees Collect" card of the details page (Fees Collect Details 2.png). */
export type CollectStudentCard = {
  id: number;
  name: string;
  admissionNo: string;
  className: string;
  sectionName: string;
  rollNo: string;
  guardianName: string;
  /** "20 Oct 2020" */
  dateOfBirth: string;
  /** The guardian's phone, as on the search list. */
  mobile: string;
};

/** The student and their working-session enrollment; null if none. */
export async function collectStudentCard(
  studentId: number,
  sessionId: number | null,
): Promise<CollectStudentCard | null> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNo: true,
      dateOfBirth: true,
      guardian: { select: { name: true, phone: true } },
      enrollments: {
        where: { sessionId: sessionId ?? 0 },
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
    className: enrollment?.class.name ?? NOT_SET,
    sectionName: enrollment?.section.name ?? NOT_SET,
    rollNo: enrollment ? String(enrollment.rollNo) : NOT_SET,
    guardianName: student.guardian.name,
    dateOfBirth: formatCalendarDate(student.dateOfBirth),
    mobile: student.guardian.phone,
  };
}

/** A line of "Fees Details": the Fees row, with what Collect and Revert need. */
export type CollectFeeRow = StudentFeeRow & {
  /** Unpaid, with no active payment: it can be ticked and paid. */
  collectable: boolean;
  /** The active payment, for Revert; null while unpaid. */
  paymentId: number | null;
  /** Its total paid in whole cents, for the Revert question. */
  paymentTotalCents: number | null;
};

/** ?page= and ?perPage=, with 100 a page by default (as designed). */
function detailsPageRequest(params: SearchParams): PageRequest {
  const one = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const perPageValue = Number(one(params.perPage));
  const perPage = (PER_PAGE_OPTIONS as readonly number[]).includes(perPageValue)
    ? (perPageValue as PerPage)
    : DETAILS_PER_PAGE;
  const pageValue = Number(one(params.page));
  const page =
    Number.isSafeInteger(pageValue) && pageValue >= 1 ? pageValue : 1;
  return { page, perPage };
}

/**
 * "Fees Details": the student's fees in the session by due date, those
 * whose group or type name holds ?q=, one page of them (a page past the end
 * shows the last one).
 */
export async function collectFeesDetails(
  studentId: number,
  sessionId: number | null,
  searchParams: SearchParams,
  today: string = todayAtSchool(),
): Promise<ListPage<CollectFeeRow>> {
  const request = detailsPageRequest(searchParams);
  const keyword = feesMasterSearchText(searchParams).toLowerCase();
  const records =
    sessionId === null ? [] : await feeRecords(studentId, sessionId);
  const { lines } = studentFeeLines(records, today);
  const shown = keyword
    ? lines.filter(
        (line) =>
          line.group.toLowerCase().includes(keyword) ||
          line.type.toLowerCase().includes(keyword),
      )
    : lines;
  const pages = pageCount(shown.length, request.perPage);
  const page = Math.min(request.page, pages);
  const start = (page - 1) * request.perPage;
  return {
    rows: shown.slice(start, start + request.perPage).map((line) => ({
      ...studentFeeRow(line),
      collectable: line.status !== "PAID" && line.payment === null,
      paymentId: line.payment?.id ?? null,
      paymentTotalCents: line.payment?.totalPaid ?? null,
    })),
    total: shown.length,
    page,
    perPage: request.perPage,
    pageCount: pages,
  };
}
