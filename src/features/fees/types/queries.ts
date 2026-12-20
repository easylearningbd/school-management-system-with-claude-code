// Reads for the Fees Type page (A-44). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { FEES_PATH } from "../entities";
import type { FeesTypeRow } from "./schemas";

/** One page of fees types, oldest first, as the design numbers them. */
export function listFeesTypes(
  searchParams: SearchParams,
): Promise<ListPage<FeesTypeRow>> {
  return listPage(
    FEES_PATH.types,
    searchParams,
    () => prisma.feesType.count(),
    ({ skip, take }) =>
      prisma.feesType.findMany({
        orderBy: { id: "asc" },
        skip,
        take,
        select: {
          id: true,
          name: true,
          code: true,
          description: true,
          status: true,
        },
      }),
  );
}
