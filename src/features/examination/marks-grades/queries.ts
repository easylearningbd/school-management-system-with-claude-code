// Reads for the Marks Grade pages (A-19, A-20). Callers check the role
// first.
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { EXAMINATION_PATH } from "../entities";
import { GRADE_NAME_MAX_LENGTH, type GradeBand } from "./rules";
import type { MarksGradeRow } from "./schemas";

const ROW = {
  id: true,
  name: true,
  point: true,
  percentFrom: true,
  percentUpto: true,
  remarks: true,
  status: true,
} as const;

type SavedRow = Prisma.MarksGradeGetPayload<{ select: typeof ROW }>;

/** The point leaves the server as "5.00": a Decimal can't go to the client. */
function toRow({ point, ...grade }: SavedRow): MarksGradeRow {
  return { ...grade, point: point.toFixed(2) };
}

/** ?q=: grades whose name contains it (the collation ignores case). */
function keyword(value: SearchParams[string]): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim().slice(0, GRADE_NAME_MAX_LENGTH);
}

/** One page of grades, highest band first, matching ?q= if given. */
export function listMarksGrades(
  searchParams: SearchParams,
): Promise<ListPage<MarksGradeRow>> {
  const q = keyword(searchParams.q);
  const where: Prisma.MarksGradeWhereInput = q ? { name: { contains: q } } : {};
  return listPage(
    EXAMINATION_PATH.marksGrades,
    searchParams,
    () => prisma.marksGrade.count({ where }),
    async ({ skip, take }) => {
      const grades = await prisma.marksGrade.findMany({
        where,
        orderBy: [{ percentFrom: "desc" }, { id: "asc" }],
        skip,
        take,
        select: ROW,
      });
      return grades.map(toRow);
    },
  );
}

/** Every active band, for the coverage warning (BR-E1). */
export function listActiveBands(): Promise<GradeBand[]> {
  return prisma.marksGrade.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      percentFrom: true,
      percentUpto: true,
      status: true,
    },
  });
}

/** The grade an edit page opens, or null when there is none with this id. */
export async function getMarksGrade(id: number): Promise<MarksGradeRow | null> {
  const grade = await prisma.marksGrade.findUnique({
    where: { id },
    select: ROW,
  });
  return grade ? toRow(grade) : null;
}
