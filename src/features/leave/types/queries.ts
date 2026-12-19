// Reads for the Leave Type page (A-40). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { LEAVE_PATH } from "../entities";
import type { LeaveTypeRow } from "./schemas";

/** One page of leave types, oldest first, as the design numbers them. */
export function listLeaveTypes(
  searchParams: SearchParams,
): Promise<ListPage<LeaveTypeRow>> {
  return listPage(
    LEAVE_PATH.admin.types,
    searchParams,
    () => prisma.leaveType.count(),
    ({ skip, take }) =>
      prisma.leaveType.findMany({
        orderBy: { id: "asc" },
        skip,
        take,
        select: {
          id: true,
          name: true,
          description: true,
          role: true,
          status: true,
        },
      }),
  );
}
