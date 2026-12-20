// Reads for A-45/A-46 Fees Master (admin). Callers check the role first.
// Fees masters are session-scoped [S]: every read takes the working
// session's id, and with no session there is nothing to show.
import "server-only";
import { choiceLabel } from "@/features/academic/class-setup/rules";
import type { Prisma } from "@/generated/prisma/client";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import { formatCalendarDate, formatMoney, toIsoDate } from "@/lib/format";
import { centsOf, centsToText } from "@/lib/money";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { FEES_PATH } from "../entities";
import { FINE_TYPE_LABEL, feesMasterSearchText, formatPercent } from "./rules";
import type {
  FeesMasterForEdit,
  FeesMasterFormOptions,
  FeesMasterRow,
} from "./schemas";

// No session yet: an id no row has, so the list is simply empty.
const NO_SESSION = -1;

function listWhere(
  sessionId: number | null,
  keyword: string,
): Prisma.FeesMasterWhereInput {
  return {
    sessionId: sessionId ?? NO_SESSION,
    // The keyword is in the group's or the type's name. The columns'
    // collation (utf8mb4_unicode_ci) ignores case.
    ...(keyword === ""
      ? {}
      : {
          OR: [
            { feesGroup: { name: { contains: keyword } } },
            { feesType: { name: { contains: keyword } } },
          ],
        }),
  };
}

/** One page of the working session's fees masters, newest first, with ?q=. */
export function listFeesMasters(
  sessionId: number | null,
  searchParams: SearchParams,
): Promise<ListPage<FeesMasterRow>> {
  const where = listWhere(sessionId, feesMasterSearchText(searchParams));
  return listPage(
    FEES_PATH.masters,
    searchParams,
    () => prisma.feesMaster.count({ where }),
    async ({ skip, take }) => {
      const masters = await prisma.feesMaster.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: {
          id: true,
          dueDate: true,
          amount: true,
          fineType: true,
          finePercentage: true,
          fineAmount: true,
          status: true,
          feesGroup: { select: { name: true } },
          feesType: { select: { name: true } },
        },
      });
      return masters.map((master) => ({
        id: master.id,
        group: master.feesGroup.name,
        type: master.feesType.name,
        dueDate: formatCalendarDate(master.dueDate),
        amount: formatMoney(centsOf(master.amount)),
        fineType: FINE_TYPE_LABEL[master.fineType],
        percentage: formatPercent(centsOf(master.finePercentage)),
        fineAmount: formatMoney(centsOf(master.fineAmount)),
        status: master.status,
      }));
    },
  );
}

/** A fees master of the working session, as the edit form holds it; null if none. */
export async function getFeesMasterForEdit(
  id: number,
  sessionId: number | null,
): Promise<FeesMasterForEdit | null> {
  if (sessionId === null) return null;
  const master = await prisma.feesMaster.findFirst({
    where: { id, sessionId },
    select: {
      id: true,
      feesGroupId: true,
      feesTypeId: true,
      dueDate: true,
      amount: true,
      fineType: true,
      finePercentage: true,
      fineAmount: true,
      status: true,
      _count: { select: { studentFees: true } },
    },
  });
  if (!master) return null;
  return {
    id: master.id,
    feesGroupId: master.feesGroupId,
    feesTypeId: master.feesTypeId,
    dueDate: toIsoDate(master.dueDate),
    amount: centsToText(centsOf(master.amount)),
    fineType: master.fineType,
    finePercentage:
      master.fineType === "PERCENTAGE"
        ? formatPercent(centsOf(master.finePercentage))
        : "",
    fineAmount:
      master.fineType === "FIXED"
        ? centsToText(centsOf(master.fineAmount))
        : "",
    status: master.status,
    assigned: master._count.studentFees > 0,
  };
}

/**
 * The Fees Group and Fees Type choices: the active ones by name, and on
 * edit the saved ones even if inactive ("(Inactive)"), so they stay chosen.
 */
export async function getFeesMasterFormOptions(
  kept: { feesGroupId: number; feesTypeId: number } | null,
): Promise<FeesMasterFormOptions> {
  const select = { id: true, name: true, status: true } as const;
  const [groups, types] = await Promise.all([
    prisma.feesGroup.findMany({
      where: {
        OR: [{ status: "ACTIVE" }, ...(kept ? [{ id: kept.feesGroupId }] : [])],
      },
      orderBy: { name: "asc" },
      select,
    }),
    prisma.feesType.findMany({
      where: {
        OR: [{ status: "ACTIVE" }, ...(kept ? [{ id: kept.feesTypeId }] : [])],
      },
      orderBy: { name: "asc" },
      select,
    }),
  ]);
  const choice = (row: (typeof groups)[number]) => ({
    id: row.id,
    label: choiceLabel(row.name, row.status),
  });
  return { groups: groups.map(choice), types: types.map(choice) };
}
