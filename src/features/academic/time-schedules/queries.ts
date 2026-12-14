// Reads for the Time Schedule page (A-12). Callers check the role first.
import "server-only";
import { listPage } from "@/lib/crud";
import { prisma } from "@/lib/db";
import type { ListPage, SearchParams } from "@/lib/pagination";
import { ACADEMIC_PATH } from "../entities";
import type { TimeScheduleRow } from "./schemas";

/**
 * One page of slots: Class slots first, then Exam slots, each by start time
 * (as compareSlots orders them). MySQL sorts an ENUM column by the order of
 * its values, CLASS before EXAM; "HH:MM" text sorts as the clock does.
 */
export function listTimeSchedules(
  searchParams: SearchParams,
): Promise<ListPage<TimeScheduleRow>> {
  return listPage(
    ACADEMIC_PATH.timeSchedules,
    searchParams,
    () => prisma.timeSchedule.count(),
    ({ skip, take }) =>
      prisma.timeSchedule.findMany({
        orderBy: [
          { type: "asc" },
          { startTime: "asc" },
          { endTime: "asc" },
          { id: "asc" },
        ],
        skip,
        take,
        select: {
          id: true,
          type: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      }),
  );
}
