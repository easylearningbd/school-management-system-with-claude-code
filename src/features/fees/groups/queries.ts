// Reads for the Fees Group page (A-43). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { FEES_PATH } from "../entities";
import type { FeesGroupRow } from "./schemas";

/** One page of fees groups, oldest first, as the design numbers them. */
export function listFeesGroups(
  searchParams: SearchParams,
): Promise<ListPage<FeesGroupRow>> {
  return listPage(
    FEES_PATH.groups,
    searchParams,
    () => prisma.feesGroup.count(),
    ({ skip, take }) =>
      prisma.feesGroup.findMany({
        orderBy: { id: "asc" },
        skip,
        take,
        select: {
          id: true,
          name: true,
          description: true,
          isOnlineAdmissionFee: true,
          status: true,
        },
      }),
  );
}
